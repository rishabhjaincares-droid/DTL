import { randomBytes, randomUUID } from 'node:crypto';
import { requireThat } from './validation.mjs';

export const DEFAULT_INSTITUTE_ID = 'inst-default';

function makeTeacherCode(code) {
  const clean = String(code || 'INST').replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 8) || 'INST';
  return `${clean}-FAC-${randomBytes(2).toString('hex').toUpperCase()}`;
}

export async function createInstitutes(db) {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS institutes(
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      code TEXT UNIQUE NOT NULL,
      email_domain TEXT NOT NULL DEFAULT '',
      teacher_join_code TEXT NOT NULL,
      created_by TEXT,
      created_at BIGINT NOT NULL
    );
  `);

  await db.run(
    `INSERT INTO institutes(id, name, code, email_domain, teacher_join_code, created_by, created_at)
     VALUES(?,?,?,?,?,?,?) ON CONFLICT (id) DO NOTHING`,
    DEFAULT_INSTITUTE_ID,
    'Scholarly Campus',
    'SCHOLAR',
    '',
    'SCHOLAR-FACULTY',
    null,
    Date.now()
  );

  async function listInstitutes() {
    const rows = await db.all(
      `SELECT i.*,
        (SELECT COUNT(*) FROM users u WHERE COALESCE(u.institute_id, 'inst-default') = i.id AND u.role = 'Student') AS student_count,
        (SELECT COUNT(*) FROM users u WHERE COALESCE(u.institute_id, 'inst-default') = i.id AND u.role = 'Teacher') AS teacher_count,
        (SELECT COUNT(*) FROM courses c WHERE COALESCE(c.institute_id, 'inst-default') = i.id) AS course_count
       FROM institutes i
       ORDER BY CASE WHEN i.id = 'inst-default' THEN 0 ELSE 1 END, i.name ASC`
    );
    return rows.map(r => ({
      id: r.id,
      name: r.name,
      code: r.code,
      emailDomain: r.email_domain || '',
      studentCount: Number(r.student_count ?? 0),
      teacherCount: Number(r.teacher_count ?? 0),
      courseCount: Number(r.course_count ?? 0)
    }));
  }

  async function getUserInstitute(user) {
    const instId = user?.institute_id || DEFAULT_INSTITUTE_ID;
    const row =
      (await db.get('SELECT * FROM institutes WHERE id = ?', instId)) ??
      (await db.get('SELECT * FROM institutes WHERE id = ?', DEFAULT_INSTITUTE_ID));
    if (!row) return null;
    return {
      id: row.id,
      name: row.name,
      code: row.code,
      emailDomain: row.email_domain || '',
      ...(user?.role === 'Teacher' ? { teacherJoinCode: row.teacher_join_code } : {})
    };
  }

  async function resolveInstituteForSignup({ instituteCode, email } = {}) {
    const cleanCode = typeof instituteCode === 'string' ? instituteCode.trim().toUpperCase() : '';
    if (cleanCode) {
      const row = await db.get('SELECT * FROM institutes WHERE UPPER(code) = ? OR UPPER(teacher_join_code) = ?', cleanCode, cleanCode);
      requireThat(row, 'No institute found with that code.', 400);
      return {
        instituteId: row.id,
        isTeacherJoin: row.teacher_join_code.toUpperCase() === cleanCode
      };
    }
    const domain = typeof email === 'string' && email.includes('@') ? email.split('@')[1].trim().toLowerCase() : '';
    if (domain) {
      const byDomain = await db.get(
        "SELECT * FROM institutes WHERE email_domain != '' AND LOWER(email_domain) = ?",
        domain
      );
      if (byDomain) return { instituteId: byDomain.id, isTeacherJoin: false };
    }
    return { instituteId: DEFAULT_INSTITUTE_ID, isTeacherJoin: false };
  }

  async function createInstitute(user, body) {
    requireThat(user.role === 'Teacher', 'Only teachers or institute administrators can register a new institute.', 403);
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const rawCode = typeof body?.code === 'string' ? body.code.trim().toUpperCase() : '';
    const emailDomain = typeof body?.emailDomain === 'string' ? body.emailDomain.trim().toLowerCase().replace(/^@/, '') : '';

    requireThat(name.length >= 2 && name.length <= 80, 'Institute name must be 2–80 characters.');
    requireThat(/^[A-Z0-9_-]{2,16}$/.test(rawCode), 'Institute code must be 2–16 letters, numbers, hyphens, or underscores.');
    if (emailDomain) {
      requireThat(/^[a-z0-9.-]+\.[a-z]{2,}$/.test(emailDomain), 'Enter a valid email domain (e.g. rvce.edu.in).');
    }

    const clash = await db.get('SELECT id FROM institutes WHERE UPPER(code) = ?', rawCode);
    requireThat(!clash, 'An institute with that code already exists.', 409);

    const id = `inst-${rawCode.toLowerCase()}-${randomUUID().slice(0, 6)}`;
    const teacherJoinCode = makeTeacherCode(rawCode);
    const now = Date.now();

    await db.transaction(async () => {
      await db.run(
        'INSERT INTO institutes(id, name, code, email_domain, teacher_join_code, created_by, created_at) VALUES(?,?,?,?,?,?,?)',
        id,
        name,
        rawCode,
        emailDomain,
        teacherJoinCode,
        user.id,
        now
      );

      // Move creator (Teacher) into the new institute
      await db.run("UPDATE users SET institute_id = ?, class_id = 'CS 2A' WHERE id = ?", id, user.id);

      // Seed a dedicated common room for the new institute
      await db.run(
        'INSERT INTO chat_channels(id, slug, name, scope, scope_value, description, invite_code, is_private, created_by, pinned_message_id, institute_id, created_at) VALUES(?,?,?,?,?,?,?,0,?,NULL,?,?)',
        `chan-common-${id}`,
        `general-${id}`,
        'general-campus',
        'common',
        name,
        `Campus-wide peer lounge for ${name}.`,
        `${rawCode}-ALL`,
        user.id,
        id,
        now
      );

      await db.run("UPDATE meta SET value = value + 1 WHERE key = 'revision'");
    });

    return {
      id,
      name,
      code: rawCode,
      emailDomain,
      teacherJoinCode
    };
  }

  async function joinInstitute(user, body) {
    const rawCode = typeof body?.code === 'string' ? body.code.trim().toUpperCase() : '';
    requireThat(rawCode.length >= 2, 'Enter an institute code or faculty invite code.');

    const inst = await db.get(
      'SELECT * FROM institutes WHERE UPPER(code) = ? OR UPPER(teacher_join_code) = ?',
      rawCode,
      rawCode
    );
    requireThat(inst, 'No institute found with that code.', 404);

    const isTeacherJoin = inst.teacher_join_code.toUpperCase() === rawCode;
    await db.transaction(async () => {
      if (isTeacherJoin) {
        await db.run("UPDATE users SET institute_id = ?, role = 'Teacher', class_id = 'CS 2A' WHERE id = ?", inst.id, user.id);
      } else if (user.institute_id !== inst.id) {
        const nextClass = user.role === 'Teacher' ? 'CS 2A' : 'unassigned-' + user.id;
        await db.run('UPDATE users SET institute_id = ?, class_id = ? WHERE id = ?', inst.id, nextClass, user.id);
      }
      await db.run("UPDATE meta SET value = value + 1 WHERE key = 'revision'");
    });

    return {
      ok: true,
      institute: {
        id: inst.id,
        name: inst.name,
        code: inst.code,
        emailDomain: inst.email_domain || '',
        ...(isTeacherJoin || user.role === 'Teacher' ? { teacherJoinCode: inst.teacher_join_code } : {})
      },
      role: isTeacherJoin ? 'Teacher' : user.role
    };
  }

  async function regenerateTeacherCode(user) {
    requireThat(user.role === 'Teacher', 'Only teachers can regenerate the faculty join code.', 403);
    const instId = user.institute_id || DEFAULT_INSTITUTE_ID;
    const inst = await db.get('SELECT * FROM institutes WHERE id = ?', instId);
    requireThat(inst, 'Institute not found.', 404);
    const nextCode = makeTeacherCode(inst.code);
    await db.run('UPDATE institutes SET teacher_join_code = ? WHERE id = ?', nextCode, instId);
    return { instituteId: instId, teacherJoinCode: nextCode };
  }

  return {
    listInstitutes,
    getUserInstitute,
    resolveInstituteForSignup,
    createInstitute,
    joinInstitute,
    regenerateTeacherCode
  };
}
