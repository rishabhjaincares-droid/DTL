import { isDeepStrictEqual } from 'node:util';
import { initialDeadlines, students, subjects } from '../src/data.ts';
import { defaultDraft, initialAssignments, initialTasks } from '../src/teacher-data.ts';
import { assignment, deadline, list, requireThat, task } from './validation.mjs';
import { createDbAdapter } from './db-adapter.mjs';
import { createAcademics } from './academics.mjs';
import { createPlanner } from './planner.mjs';
import { createCourses } from './courses.mjs';
import { createMaterials } from './materials.mjs';
import { createPapers } from './papers.mjs';
import { createQuiz } from './quiz.mjs';
import { createSubmissions } from './submissions.mjs';
import { createNotificationsAndInterventions } from './notifications.mjs';
import { createPeerChat } from './chat.mjs';
import { createInstitutes, DEFAULT_INSTITUTE_ID } from './institutes.mjs';

export async function openDatabase(filename, options = {}) {
  const sql = await createDbAdapter({
    filename: filename ?? ':memory:',
    databaseUrl: options.databaseUrl ?? ''
  });

  await sql.exec(`
    CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, value BIGINT NOT NULL);
    CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, role TEXT NOT NULL, name TEXT NOT NULL, class_id TEXT NOT NULL, roll_no TEXT, institute_id TEXT NOT NULL DEFAULT 'inst-default');
    CREATE TABLE IF NOT EXISTS assignments(id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id), class_id TEXT NOT NULL, data TEXT NOT NULL, institute_id TEXT NOT NULL DEFAULT 'inst-default');
    CREATE TABLE IF NOT EXISTS recipients(assignment_id TEXT REFERENCES assignments(id) ON DELETE CASCADE, student_id TEXT REFERENCES users(id), PRIMARY KEY(assignment_id, student_id));
    CREATE TABLE IF NOT EXISTS resources(owner_id TEXT NOT NULL REFERENCES users(id), kind TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY(owner_id, kind));
    CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), expires BIGINT NOT NULL);
    INSERT INTO meta VALUES('revision', 0) ON CONFLICT (key) DO NOTHING;
  `);

  for (const ddl of [
    'ALTER TABLE users ADD COLUMN roll_no TEXT',
    "ALTER TABLE users ADD COLUMN institute_id TEXT NOT NULL DEFAULT 'inst-default'",
    "ALTER TABLE assignments ADD COLUMN institute_id TEXT NOT NULL DEFAULT 'inst-default'"
  ]) {
    try {
      await sql.exec(ddl);
    } catch {
      // Column already exists
    }
  }
  await sql.run("UPDATE users SET roll_no = id WHERE roll_no IS NULL");

  const setResource = async (owner, kind, value) =>
    sql.run(
      'INSERT INTO resources VALUES(?,?,?) ON CONFLICT(owner_id,kind) DO UPDATE SET data=excluded.data',
      owner,
      kind,
      JSON.stringify(value)
    );

  const getResource = async (owner, kind, fallback) => {
    const row = await sql.get('SELECT data FROM resources WHERE owner_id=? AND kind=?', owner, kind);
    return row ? JSON.parse(row.data) : fallback;
  };

  const revision = async () => Number((await sql.get("SELECT value FROM meta WHERE key='revision'")).value);
  const members = async teacherId => {
    const teacher = teacherId ? await sql.get('SELECT institute_id FROM users WHERE id=?', teacherId) : null;
    const instId = teacher?.institute_id || DEFAULT_INSTITUTE_ID;
    const rows = teacherId
      ? await sql.all(
          `SELECT DISTINCT id FROM users WHERE role='Student' AND COALESCE(institute_id, 'inst-default')=? AND (
            (class_id='CS2A' AND ?='inst-default') OR id IN (
              SELECT e.student_id FROM course_enrollments e
              JOIN courses c ON c.id=e.course_id
              WHERE c.teacher_id=? AND e.status='approved'
            )
          )`,
          instId,
          instId,
          teacherId
        )
      : await sql.all("SELECT id FROM users WHERE role='Student' AND class_id='CS2A' AND COALESCE(institute_id, 'inst-default')='inst-default'");
    return rows.map(row => row.id);
  };
  const allowedSubjects = async (instId = DEFAULT_INSTITUTE_ID) => {
    const extra = await sql.all("SELECT DISTINCT subject FROM courses WHERE COALESCE(institute_id, 'inst-default')=?", instId);
    if (instId !== DEFAULT_INSTITUTE_ID && extra.length > 0) {
      return Array.from(new Set(extra.map(r => r.subject)));
    }
    return Array.from(new Set([...subjects, ...extra.map(r => r.subject)]));
  };

  async function storeAssignment(owner, item) {
    const classId = item.className || 'CS 2A';
    const ownerRow = await sql.get('SELECT institute_id FROM users WHERE id=?', owner);
    const instId = ownerRow?.institute_id || DEFAULT_INSTITUTE_ID;
    await sql.run(
      'INSERT INTO assignments(id, owner_id, class_id, data, institute_id) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET class_id=excluded.class_id, data=excluded.data',
      item.id,
      owner,
      classId,
      JSON.stringify(item),
      instId
    );
    await sql.run('DELETE FROM recipients WHERE assignment_id=?', item.id);
    for (const student of item.recipientIds) {
      await sql.run('INSERT INTO recipients VALUES(?,?) ON CONFLICT (assignment_id, student_id) DO NOTHING', item.id, student);
    }
  }

  if (!(await sql.get("SELECT value FROM meta WHERE key='seeded'"))) {
    await sql.transaction(async () => {
      for (const [index, student] of students.entries()) {
        const sid = 'CS240' + (index + 1);
        await sql.run('INSERT INTO users(id, role, name, class_id, roll_no) VALUES(?,?,?,?,?) ON CONFLICT (id) DO NOTHING', sid, 'Student', student.name, 'CS2A', sid);
      }
      for (const [id, name] of [
        ['MC', 'Dr. Maya Chen'],
        ['DL', 'Prof. Daniel Lee'],
        ['SP', 'Prof. Sarah Patel'],
        ['JW', 'Prof. James Wilson']
      ]) {
        await sql.run('INSERT INTO users(id, role, name, class_id, roll_no) VALUES(?,?,?,?,?) ON CONFLICT (id) DO NOTHING', id, 'Teacher', name, 'CS2A', id);
      }
      for (const item of initialAssignments) await storeAssignment('MC', item);
      for (const [id, owner] of [
        ['2', 'DL'],
        ['5', 'SP'],
        ['6', 'JW']
      ]) {
        const item = initialDeadlines.find(value => value.id === id);
        await storeAssignment(owner, {
          ...defaultDraft,
          id,
          title: item.title,
          notes: item.notes,
          subject: item.subject,
          date: item.date,
          time: item.time,
          closed: false,
          submitted: 0,
          total: 42
        });
      }
      await setResource('CS2401', 'personal', initialDeadlines.filter(item => item.origin === 'Personal'));
      await setResource(
        'CS2401',
        'progress',
        Object.fromEntries(initialDeadlines.filter(item => item.origin === 'Teacher assigned').map(item => [item.id, item.status]))
      );
      await setResource('MC', 'tasks', initialTasks);
      await setResource('MC', 'draft', defaultDraft);
      await sql.run("INSERT INTO meta VALUES('seeded', 1) ON CONFLICT (key) DO NOTHING");
    });
  }

  const institutes = await createInstitutes(sql);
  const courses = await createCourses(sql);
  const academics = await createAcademics(sql);
  const planner = await createPlanner(sql, options.plannerOptions);
  const materials = await createMaterials(sql);
  const papers = await createPapers(sql);
  const quiz = await createQuiz(sql, options.plannerOptions);
  const submissions = await createSubmissions(sql);
  const notifications = await createNotificationsAndInterventions(sql);
  const chat = await createPeerChat(sql);

  async function snapshot(user) {
    const instId = user.institute_id || DEFAULT_INSTITUTE_ID;
    const progress = await getResource(user.id, 'progress', {});
    const audienceCheck = sql.isPostgres
      ? "(a.data::jsonb->>'audience')='Entire class'"
      : "json_extract(a.data,'$.audience')='Entire class'";
    const rows =
      user.role === 'Teacher'
        ? await sql.all(
            "SELECT a.*, u.name FROM assignments a JOIN users u ON u.id=a.owner_id WHERE a.owner_id=? AND COALESCE(a.institute_id, 'inst-default')=?",
            user.id,
            instId
          )
        : await sql.all(
            `SELECT DISTINCT a.*, u.name FROM assignments a JOIN users u ON u.id=a.owner_id
             WHERE COALESCE(a.institute_id, 'inst-default')=? AND (a.class_id=? OR a.class_id IN (
               SELECT c.class_name FROM course_enrollments e JOIN courses c ON c.id=e.course_id WHERE e.student_id=? AND e.status='approved'
             )) AND (${audienceCheck} OR EXISTS(SELECT 1 FROM recipients r WHERE r.assignment_id=a.id AND r.student_id=?))`,
            instId,
            user.class_id,
            user.id,
            user.id
          );

    const shared = rows.map(row => {
      const item = JSON.parse(row.data);
      const seeded = initialDeadlines.find(value => value.id === item.id);
      return {
        id: item.id,
        title: item.title,
        subject: item.subject,
        notes: item.notes,
        date: item.date,
        time: item.time,
        origin: 'Teacher assigned',
        status: progress[item.id] ?? (item.closed ? 'Completed' : 'To do'),
        priority: seeded?.priority ?? 'Medium',
        assignedBy: row.name,
        className: item.className || row.class_id || 'CS 2A',
        ...(item.audience === 'Selected students' ? { recipientIds: user.role === 'Student' ? [user.id] : item.recipientIds } : {})
      };
    });

    const deadlines = user.role === 'Student' ? [...shared, ...(await getResource(user.id, 'personal', []))] : shared;
    const referenceOrder = new Map(initialDeadlines.map((item, index) => [item.id, index]));
    deadlines.sort(
      (a, b) => (referenceOrder.get(a.id) ?? initialDeadlines.length) - (referenceOrder.get(b.id) ?? initialDeadlines.length)
    );

    const teacherClasses =
      user.role === 'Teacher'
        ? Array.from(
            new Set([
              user.class_id,
              ...(await sql.all('SELECT DISTINCT class_name FROM courses WHERE teacher_id = ?', user.id)).map(r => r.class_name),
              ...(await sql.all('SELECT DISTINCT class_id FROM assignments WHERE owner_id = ?', user.id)).map(r => r.class_id)
            ])
          ).filter(Boolean)
        : [user.class_id];

    const subCounts = new Map();
    try {
      const counts = await sql.all('SELECT assignment_id, COUNT(*) AS cnt FROM assignment_submissions GROUP BY assignment_id');
      for (const c of counts) subCounts.set(c.assignment_id, Number(c.cnt));
    } catch {
      /* table ready */
    }

    const classStudentCounts = new Map();
    try {
      const classRows = await sql.all("SELECT class_id, COUNT(*) AS cnt FROM users WHERE role='Student' GROUP BY class_id");
      for (const r of classRows) {
        const key = String(r.class_id || '').replace(/\s+/g, '').toUpperCase();
        classStudentCounts.set(key, (classStudentCounts.get(key) ?? 0) + Number(r.cnt));
      }
      const enrollRows = await sql.all(
        "SELECT c.class_name, COUNT(DISTINCT e.student_id) AS cnt FROM course_enrollments e JOIN courses c ON c.id=e.course_id WHERE e.status='approved' GROUP BY c.class_name"
      );
      for (const r of enrollRows) {
        const key = String(r.class_name || '').replace(/\s+/g, '').toUpperCase();
        classStudentCounts.set(key, Math.max(classStudentCounts.get(key) ?? 0, Number(r.cnt)));
      }
    } catch {
      /* ignore */
    }

    const teacherAssignments =
      user.role === 'Teacher'
        ? rows.map(row => {
            const parsed = JSON.parse(row.data);
            const normCls = String(parsed.className || row.class_id || 'CS 2A').replace(/\s+/g, '').toUpperCase();
            const realTotal =
              parsed.audience === 'Selected students'
                ? (parsed.recipientIds?.length ?? 0)
                : classStudentCounts.get(normCls) || 0;
            return {
              ...parsed,
              submitted: subCounts.get(parsed.id) ?? 0,
              total: realTotal
            };
          })
        : [];

    const allKnownSubjects = await allowedSubjects(instId);

    return {
      user: { id: user.id, role: user.role, name: user.name, rollNo: user.roll_no || user.id, instituteId: instId },
      institute: await institutes.getUserInstitute(user),
      revision: await revision(),
      deadlines,
      assignments: teacherAssignments,
      tasks: user.role === 'Teacher' ? await getResource(user.id, 'tasks', []) : [],
      draft: user.role === 'Teacher' ? await getResource(user.id, 'draft', defaultDraft) : null,
      courses: await courses.getCourses(user),
      classes: teacherClasses,
      subjects: allKnownSubjects,
      academics: await academics.project(user),
      attendanceSessions: await academics.attendanceSessions(user),
      assessments: await academics.assessments(user)
    };
  }

  async function update(user, body) {
    return sql.transaction(async () => {
      requireThat(Number.isSafeInteger(body?.revision), 'A workspace revision is required.');
      requireThat(body.revision === (await revision()), 'This workspace changed in another session. Reload before retrying.', 409);
      requireThat(body.changes && typeof body.changes === 'object' && !Array.isArray(body.changes), 'Expected workspace changes.');
      const keys = Object.keys(body.changes);
      const allowed = user.role === 'Teacher' ? ['assignments', 'tasks', 'draft', 'attendanceSessions', 'assessments'] : ['deadlines'];
      requireThat(keys.length > 0 && keys.every(key => allowed.includes(key)), 'This role cannot change the requested resource.', 403);

      if ('deadlines' in body.changes) {
        const validSubjects = await allowedSubjects(user.institute_id || DEFAULT_INSTITUTE_ID);
        const next = list(body.changes.deadlines, 'deadlines').map(item => deadline(item, validSubjects));
        const current = (await snapshot(user)).deadlines;
        const shared = current.filter(item => item.origin === 'Teacher assigned');
        for (const item of shared) {
          const incoming = next.find(value => value.id === item.id);
          requireThat(incoming && isDeepStrictEqual({ ...incoming, status: item.status }, item), 'Shared assignment details are read-only for students.', 403);
        }
        for (const item of next) {
          if (item.origin === 'Teacher assigned') {
            requireThat(shared.some(value => value.id === item.id), 'Assignment is not available to this student.', 403);
          } else {
            requireThat(!(await sql.get('SELECT id FROM assignments WHERE id=?', item.id)), 'Record ID is already in use.', 409);
            requireThat(!item.recipientIds && !item.assignedBy && !item.className, 'Personal deadlines cannot assign other students.');
          }
        }
        await setResource(user.id, 'personal', next.filter(item => item.origin === 'Personal'));
        await setResource(user.id, 'progress', {
          ...(await getResource(user.id, 'progress', {})),
          ...Object.fromEntries(next.filter(item => item.origin === 'Teacher assigned').map(item => [item.id, item.status]))
        });
      }

      if ('assignments' in body.changes) {
        const incoming = list(body.changes.assignments, 'assignments');
        const current = await sql.all('SELECT id, data FROM assignments WHERE owner_id=?', user.id);
        requireThat(current.every(item => incoming.some(value => value.id === item.id)), 'Close assignments instead of removing them.');
        const memberIds = await members(user.id);
        const validSubjects = await allowedSubjects();
        const personalRows = await sql.all("SELECT data FROM resources WHERE kind='personal'");
        for (const value of incoming) {
          const normalized = assignment(value, memberIds, false, validSubjects);
          const existing = await sql.get('SELECT owner_id, data FROM assignments WHERE id=?', value.id);
          requireThat(!existing || existing.owner_id === user.id, 'This assignment belongs to another teacher.', 403);
          if (!existing) {
            requireThat(
              !personalRows.some(row => JSON.parse(row.data).some(item => item.id === value.id)),
              'Record ID is already in use.',
              409
            );
          }
          const previous = existing ? JSON.parse(existing.data) : null;
          normalized.submitted = previous?.submitted ?? 0;
          normalized.total = normalized.audience === 'Entire class' ? 42 : normalized.recipientIds.length;
          await storeAssignment(user.id, normalized);
        }
      }

      if ('tasks' in body.changes) await setResource(user.id, 'tasks', list(body.changes.tasks, 'personal tasks').map(task));
      if ('draft' in body.changes) {
        await setResource(user.id, 'draft', assignment(body.changes.draft, await members(user.id), true, await allowedSubjects()));
      }
      await academics.apply(user, body.changes);
      await sql.run("UPDATE meta SET value=value+1 WHERE key='revision'");
      return snapshot(user);
    });
  }

  async function updateRollNo(actor, targetStudentId, rawRollNo) {
    const clean = typeof rawRollNo === 'string' ? rawRollNo.trim().toUpperCase() : '';
    requireThat(/^[A-Z0-9_-]{2,30}$/.test(clean), 'Roll number must be 2–30 letters, digits, hyphens, or underscores.');

    const target = await sql.get("SELECT * FROM users WHERE id=? AND role='Student'", targetStudentId);
    requireThat(target, 'Student record not found.', 404);

    if (actor.role === 'Student') {
      requireThat(actor.id === targetStudentId, 'You can only update your own roll number.', 403);
    } else {
      const allowedIds = await members(actor.id);
      requireThat(allowedIds.includes(targetStudentId), 'You can only update roll numbers for students enrolled in your classes.', 403);
    }

    const clash = await sql.get("SELECT id FROM users WHERE UPPER(roll_no)=? AND id<>?", clean, targetStudentId);
    requireThat(!clash, 'That roll number is already assigned to another student.', 409);

    await sql.transaction(async () => {
      await sql.run('UPDATE users SET roll_no=? WHERE id=?', clean, targetStudentId);
      await sql.run("UPDATE meta SET value=value+1 WHERE key='revision'");
    });

    return { ok: true, studentId: targetStudentId, rollNo: clean };
  }

  async function updateStudentClass(actor, targetStudentId, rawClassName) {
    requireThat(actor.role === 'Teacher', 'Only teachers can assign student classes.', 403);
    const clean = typeof rawClassName === 'string' ? rawClassName.trim() : '';
    requireThat(clean.length >= 2 && clean.length <= 40, 'Class name must be between 2 and 40 characters.');

    const target = await sql.get("SELECT * FROM users WHERE id=? AND role='Student'", targetStudentId);
    requireThat(target, 'Student record not found.', 404);

    const allowedIds = await members(actor.id);
    requireThat(allowedIds.includes(targetStudentId), 'You can only update classes for students enrolled in your classes.', 403);

    await sql.transaction(async () => {
      await sql.run('UPDATE users SET class_id=? WHERE id=?', clean, targetStudentId);
      await sql.run("UPDATE meta SET value=value+1 WHERE key='revision'");
    });

    return { ok: true, studentId: targetStudentId, className: clean };
  }

  return {
    dialect: sql.dialect,
    db: sql.rawDb,
    sql,
    snapshot,
    update,
    updateRollNo,
    updateStudentClass,
    institutes,
    revision,
    planner,
    courses,
    materials,
    papers,
    quiz,
    submissions,
    notifications,
    chat,
    academics,
    close: () => sql.close()
  };
}
