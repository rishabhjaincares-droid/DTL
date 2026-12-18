import { randomBytes } from 'node:crypto';
import { subjects } from '../src/data.ts';
import { ApiError, requireThat } from './validation.mjs';

export function generateJoinCode(prefix = 'CLS') {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const cleanPrefix = prefix.replace(/[^A-Z0-9]/gi, '').slice(0, 4).toUpperCase() || 'CLS';
  let rand = '';
  while (rand.length < 4) {
    const byte = randomBytes(1)[0];
    if (byte >= 256 - (256 % chars.length)) continue;
    rand += chars[byte % chars.length];
  }
  return `${cleanPrefix}-${rand}`;
}

export async function createCourses(db) {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS courses(
      id TEXT PRIMARY KEY,
      teacher_id TEXT NOT NULL REFERENCES users(id),
      subject TEXT NOT NULL,
      class_name TEXT NOT NULL,
      join_code TEXT UNIQUE NOT NULL,
      is_open INTEGER NOT NULL DEFAULT 1,
      institute_id TEXT NOT NULL DEFAULT 'inst-default',
      created_at BIGINT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS course_enrollments(
      course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL CHECK(status IN ('pending', 'approved', 'rejected')),
      requested_at BIGINT NOT NULL,
      responded_at BIGINT DEFAULT NULL,
      PRIMARY KEY (course_id, student_id)
    );
    CREATE TABLE IF NOT EXISTS teaching_subjects(
      teacher_id TEXT REFERENCES users(id),
      subject TEXT NOT NULL,
      PRIMARY KEY(teacher_id, subject)
    );
    CREATE INDEX IF NOT EXISTS idx_course_enrollments_student ON course_enrollments(student_id);
    CREATE INDEX IF NOT EXISTS idx_course_enrollments_status ON course_enrollments(status);
  `);

  try {
    await db.exec("ALTER TABLE courses ADD COLUMN institute_id TEXT NOT NULL DEFAULT 'inst-default'");
  } catch {
    // Column already exists
  }

  if (!(await db.get("SELECT value FROM meta WHERE key='courses_seeded'"))) {
    await db.transaction(async () => {
      const defaultCourses = [
        { id: 'course-ds-2a', teacherId: 'MC', subject: subjects[0], className: 'CS 2A', code: 'DS-2A-MC' },
        { id: 'course-db-2a', teacherId: 'MC', subject: subjects[1], className: 'CS 2A', code: 'DB-2A-MC' },
        { id: 'course-ma-2a', teacherId: 'DL', subject: subjects[2], className: 'CS 2A', code: 'MA-2A-DL' },
        { id: 'course-os-2a', teacherId: 'SP', subject: subjects[3], className: 'CS 2A', code: 'OS-2A-SP' },
        { id: 'course-cn-2a', teacherId: 'JW', subject: subjects[4], className: 'CS 2A', code: 'CN-2A-JW' }
      ];

      const now = Date.now();
      for (const c of defaultCourses) {
        await db.run(
          "INSERT INTO courses(id, teacher_id, subject, class_name, join_code, is_open, institute_id, created_at) VALUES(?,?,?,?,?,1,'inst-default',?) ON CONFLICT (id) DO NOTHING",
          c.id,
          c.teacherId,
          c.subject,
          c.className,
          c.code,
          now
        );
      }

      const seedStudents = await db.all("SELECT id FROM users WHERE role='Student' AND class_id='CS2A'");
      for (const s of seedStudents) {
        for (const c of defaultCourses) {
          await db.run(
            'INSERT INTO course_enrollments VALUES(?,?,?,?,?) ON CONFLICT (course_id, student_id) DO NOTHING',
            c.id,
            s.id,
            'approved',
            now,
            now
          );
        }
      }

      await db.run("INSERT INTO meta VALUES('courses_seeded', 1) ON CONFLICT (key) DO NOTHING");
    });
  }

  async function getCourses(user) {
    const instId = user.institute_id || 'inst-default';
    if (user.role === 'Teacher') {
      const courses = await db.all(
        `SELECT c.*,
          (SELECT COUNT(*) FROM course_enrollments e WHERE e.course_id=c.id AND e.status='approved') AS enrolled_count,
          (SELECT COUNT(*) FROM course_enrollments e WHERE e.course_id=c.id AND e.status='pending') AS pending_count
        FROM courses c
        WHERE c.teacher_id = ? AND COALESCE(c.institute_id, 'inst-default') = ?
        ORDER BY c.subject`,
        user.id,
        instId
      );

      return courses.map(c => ({
        id: c.id,
        subject: c.subject,
        className: c.class_name,
        joinCode: c.join_code,
        isOpen: Boolean(c.is_open),
        enrolledCount: Number(c.enrolled_count),
        pendingCount: Number(c.pending_count),
        createdAt: Number(c.created_at)
      }));
    }

    const enrollments = await db.all(
      `SELECT e.course_id, e.status, e.requested_at, e.responded_at,
              c.subject, c.class_name, u.name AS teacher_name
      FROM course_enrollments e
      JOIN courses c ON c.id = e.course_id
      JOIN users u ON u.id = c.teacher_id
      WHERE e.student_id = ? AND COALESCE(c.institute_id, 'inst-default') = ?
      ORDER BY e.requested_at DESC`,
      user.id,
      instId
    );

    return enrollments.map(e => ({
      courseId: e.course_id,
      subject: e.subject,
      className: e.class_name,
      teacherName: e.teacher_name,
      status: e.status,
      requestedAt: Number(e.requested_at),
      respondedAt: e.responded_at === null || e.responded_at === undefined ? null : Number(e.responded_at)
    }));
  }

  async function requestJoin(user, rawCode) {
    requireThat(user.role === 'Student', 'Only students can join courses.', 403);
    const code = String(rawCode || '').trim().toUpperCase();
    requireThat(code.length >= 4 && code.length <= 32, 'Enter a valid join code.');

    const course = await db.get('SELECT * FROM courses WHERE join_code = ?', code);
    requireThat(course, 'No class found with that join code. Please check with your teacher.', 404);
    requireThat(
      (course.institute_id || 'inst-default') === (user.institute_id || 'inst-default'),
      'That join code belongs to a different institute.',
      403
    );
    requireThat(course.is_open, 'This class is currently closed to new enrollments.', 400);

    const existing = await db.get(
      'SELECT * FROM course_enrollments WHERE course_id = ? AND student_id = ?',
      course.id,
      user.id
    );

    if (existing && existing.status === 'approved') {
      throw new ApiError(400, 'You are already enrolled in this class.');
    }

    const now = Date.now();
    await db.transaction(async () => {
      await db.run(
        `INSERT INTO course_enrollments (course_id, student_id, status, requested_at, responded_at)
         VALUES (?, ?, 'pending', ?, NULL)
         ON CONFLICT(course_id, student_id) DO UPDATE SET
           status = 'pending', requested_at = excluded.requested_at, responded_at = NULL`,
        course.id,
        user.id,
        now
      );
      await db.run("UPDATE meta SET value = value + 1 WHERE key = 'revision'");
    });

    const teacher = await db.get('SELECT name FROM users WHERE id = ?', course.teacher_id);
    return {
      courseId: course.id,
      subject: course.subject,
      className: course.class_name,
      teacherName: teacher?.name || 'Teacher',
      status: 'pending',
      requestedAt: now
    };
  }

  async function getPendingRequests(user) {
    requireThat(user.role === 'Teacher', 'Only teachers can view enrollment requests.', 403);
    const rows = await db.all(
      `SELECT e.course_id, e.student_id, e.requested_at,
              c.subject, c.class_name,
              u.name AS student_name
      FROM course_enrollments e
      JOIN courses c ON c.id = e.course_id
      JOIN users u ON u.id = e.student_id
      WHERE c.teacher_id = ? AND e.status = 'pending'
      ORDER BY e.requested_at ASC`,
      user.id
    );
    return rows.map(r => ({
      courseId: r.course_id,
      studentId: r.student_id,
      studentName: r.student_name,
      subject: r.subject,
      className: r.class_name,
      requestedAt: Number(r.requested_at)
    }));
  }

  async function respondRequest(user, { courseId, studentId, action }) {
    requireThat(user.role === 'Teacher', 'Only teachers can approve or reject enrollments.', 403);
    requireThat(['approve', 'reject'].includes(action), 'Action must be approve or reject.');

    const course = await db.get('SELECT * FROM courses WHERE id = ? AND teacher_id = ?', courseId, user.id);
    requireThat(course, 'Course not found or unauthorized.', 404);

    const enrollment = await db.get(
      'SELECT * FROM course_enrollments WHERE course_id = ? AND student_id = ?',
      courseId,
      studentId
    );
    requireThat(enrollment, 'Enrollment request not found.', 404);
    requireThat(enrollment.status === 'pending', 'This request has already been responded to.', 409);

    const newStatus = action === 'approve' ? 'approved' : 'rejected';
    const now = Date.now();

    await db.transaction(async () => {
      await db.run(
        `UPDATE course_enrollments
         SET status = ?, responded_at = ?
         WHERE course_id = ? AND student_id = ?`,
        newStatus,
        now,
        courseId,
        studentId
      );

      if (action === 'approve') {
        const student = await db.get('SELECT class_id FROM users WHERE id = ?', studentId);
        if (student && student.class_id.startsWith('unassigned-')) {
          await db.run('UPDATE users SET class_id = ? WHERE id = ?', course.class_name, studentId);
        }
      }

      await db.run("UPDATE meta SET value = value + 1 WHERE key = 'revision'");
    });

    return { ok: true, courseId, studentId, status: newStatus, respondedAt: now };
  }

  async function respondAllPending(user) {
    requireThat(user.role === 'Teacher', 'Only teachers can approve enrollments.', 403);
    const pending = await getPendingRequests(user);
    if (pending.length === 0) return { ok: true, approvedCount: 0 };

    const now = Date.now();
    await db.transaction(async () => {
      for (const req of pending) {
        const res = await db.run(
          `UPDATE course_enrollments
           SET status = 'approved', responded_at = ?
           WHERE course_id = ? AND student_id = ? AND status = 'pending'`,
          now,
          req.courseId,
          req.studentId
        );
        if (res.changes > 0) {
          const student = await db.get('SELECT class_id FROM users WHERE id = ?', req.studentId);
          if (student && student.class_id.startsWith('unassigned-')) {
            await db.run('UPDATE users SET class_id = ? WHERE id = ?', req.className, req.studentId);
          }
        }
      }
      await db.run("UPDATE meta SET value = value + 1 WHERE key = 'revision'");
    });

    return { ok: true, approvedCount: pending.length };
  }

  async function regenerateCode(user, courseId) {
    requireThat(user.role === 'Teacher', 'Only teachers can regenerate join codes.', 403);
    const course = await db.get('SELECT * FROM courses WHERE id = ? AND teacher_id = ?', courseId, user.id);
    requireThat(course, 'Course not found or unauthorized.', 404);

    return db.transaction(async () => {
      let nextCode;
      let attempts = 0;
      while (!nextCode && attempts < 10) {
        attempts++;
        const candidate = generateJoinCode(course.subject.slice(0, 3));
        const clash = await db.get('SELECT id FROM courses WHERE join_code = ?', candidate);
        if (!clash) nextCode = candidate;
      }
      requireThat(nextCode, 'Could not generate a unique code. Try again.');
      await db.run('UPDATE courses SET join_code = ? WHERE id = ?', nextCode, courseId);
      await db.run("UPDATE meta SET value = value + 1 WHERE key = 'revision'");
      return { courseId, joinCode: nextCode };
    });
  }

  async function toggleOpen(user, courseId, isOpen) {
    requireThat(user.role === 'Teacher', 'Only teachers can change enrollment state.', 403);
    const course = await db.get('SELECT * FROM courses WHERE id = ? AND teacher_id = ?', courseId, user.id);
    requireThat(course, 'Course not found or unauthorized.', 404);

    const openVal = isOpen ? 1 : 0;
    await db.transaction(async () => {
      await db.run('UPDATE courses SET is_open = ? WHERE id = ?', openVal, courseId);
      await db.run("UPDATE meta SET value = value + 1 WHERE key = 'revision'");
    });

    return { courseId, isOpen: Boolean(openVal) };
  }

  async function createCourse(user, { subject, className }) {
    requireThat(user.role === 'Teacher', 'Only teachers can create classes.', 403);
    const cleanSubj = String(subject || '').trim();
    const cleanClass = String(className || '').trim();
    requireThat(cleanSubj.length >= 2 && cleanSubj.length <= 80, 'Enter a valid subject name (2-80 chars).');
    requireThat(cleanClass.length >= 2 && cleanClass.length <= 40, 'Enter a valid class/section name (2-40 chars).');

    const courseId = `course-${cleanSubj.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8)}-${cleanClass.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 6)}-${randomBytes(3).toString('hex')}`;
    const now = Date.now();

    return db.transaction(async () => {
      let joinCode;
      let attempts = 0;
      while (!joinCode && attempts < 15) {
        attempts++;
        const candidate = generateJoinCode(cleanSubj.slice(0, 3));
        const clash = await db.get('SELECT id FROM courses WHERE join_code = ?', candidate);
        if (!clash) joinCode = candidate;
      }
      requireThat(joinCode, 'Could not generate a unique join code. Try again.');

      const instId = user.institute_id || 'inst-default';
      await db.run('INSERT INTO teaching_subjects VALUES (?, ?) ON CONFLICT (teacher_id, subject) DO NOTHING', user.id, cleanSubj);
      await db.run(
        'INSERT INTO courses(id, teacher_id, subject, class_name, join_code, is_open, institute_id, created_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?)',
        courseId,
        user.id,
        cleanSubj,
        cleanClass,
        joinCode,
        instId,
        now
      );
      // Ensure assessment slots exist for this custom class & subject so marks entry works immediately
      for (const [kindIdx, kind] of ['Test 1', 'Test 2', 'Course'].entries()) {
        const assessId = `marks-${cleanSubj.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8)}-${cleanClass.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 6)}-${kindIdx}`;
        await db.run(
          'INSERT INTO assessments(id, class_id, subject, kind, published, max_score) VALUES(?,?,?,?,0,50) ON CONFLICT (class_id, subject, kind) DO NOTHING',
          assessId,
          cleanClass.replace(/\s+/g, ''),
          cleanSubj,
          kind
        );
      }
      await db.run("UPDATE meta SET value = value + 1 WHERE key = 'revision'");

      return {
        id: courseId,
        subject: cleanSubj,
        className: cleanClass,
        joinCode,
        isOpen: true,
        enrolledCount: 0,
        pendingCount: 0,
        createdAt: now
      };
    });
  }

  async function getCourseStudents(user, courseId) {
    requireThat(user.role === 'Teacher', 'Only teachers can view course rosters.', 403);
    const course = await db.get('SELECT * FROM courses WHERE id = ? AND teacher_id = ?', courseId, user.id);
    requireThat(course, 'Course not found or unauthorized.', 404);

    const rows = await db.all(
      `SELECT u.id, u.name, u.roll_no, u.class_id, e.responded_at
       FROM course_enrollments e
       JOIN users u ON u.id = e.student_id
       WHERE e.course_id = ? AND e.status = 'approved'
       ORDER BY u.name, u.id`,
      courseId
    );
    return rows.map(r => ({
      id: r.id,
      name: r.name,
      rollNo: r.roll_no || r.id,
      className: r.class_id && !String(r.class_id).startsWith('unassigned-') ? r.class_id : 'Unassigned',
      enrolledAt: r.responded_at
    }));
  }

  return {
    getCourses,
    requestJoin,
    getPendingRequests,
    respondRequest,
    respondAllPending,
    regenerateCode,
    toggleOpen,
    createCourse,
    getCourseStudents
  };
}
