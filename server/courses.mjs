import { randomBytes } from 'node:crypto';
import { subjects } from '../src/data.ts';
import { ApiError, requireThat } from './validation.mjs';

export function generateJoinCode(prefix = 'CLS') {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const cleanPrefix = prefix.replace(/[^A-Z0-9]/gi, '').slice(0, 4).toUpperCase() || 'CLS';
  let rand = '';
  // Rejection-sampling: discard bytes that would cause modulo bias
  while (rand.length < 4) {
    const byte = randomBytes(1)[0];
    if (byte >= 256 - (256 % chars.length)) continue;
    rand += chars[byte % chars.length];
  }
  return `${cleanPrefix}-${rand}`;
}

export function createCourses(db, transaction) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS courses(
      id TEXT PRIMARY KEY,
      teacher_id TEXT NOT NULL REFERENCES users(id),
      subject TEXT NOT NULL,
      class_name TEXT NOT NULL,
      join_code TEXT UNIQUE NOT NULL,
      is_open INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS course_enrollments(
      course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL CHECK(status IN ('pending', 'approved', 'rejected')),
      requested_at INTEGER NOT NULL,
      responded_at INTEGER DEFAULT NULL,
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

  if (!db.prepare("SELECT value FROM meta WHERE key='courses_seeded'").get()) {
    transaction(() => {
      const defaultCourses = [
        { id: 'course-ds-2a', teacherId: 'MC', subject: subjects[0], className: 'CS 2A', code: 'DS-2A-MC' },
        { id: 'course-db-2a', teacherId: 'MC', subject: subjects[1], className: 'CS 2A', code: 'DB-2A-MC' },
        { id: 'course-ma-2a', teacherId: 'DL', subject: subjects[2], className: 'CS 2A', code: 'MA-2A-DL' },
        { id: 'course-os-2a', teacherId: 'SP', subject: subjects[3], className: 'CS 2A', code: 'OS-2A-SP' },
        { id: 'course-cn-2a', teacherId: 'JW', subject: subjects[4], className: 'CS 2A', code: 'CN-2A-JW' },
      ];

      const now = Date.now();
      for (const c of defaultCourses) {
        db.prepare('INSERT OR IGNORE INTO courses VALUES(?,?,?,?,?,?,?)').run(
          c.id, c.teacherId, c.subject, c.className, c.code, 1, now
        );
      }

      // Pre-approve seed students (CS2401..CS2408) for all 5 core courses
      const seedStudents = db.prepare("SELECT id FROM users WHERE role='Student' AND class_id='CS2A'").all();
      for (const s of seedStudents) {
        for (const c of defaultCourses) {
          db.prepare('INSERT OR IGNORE INTO course_enrollments VALUES(?,?,?,?,?)').run(
            c.id, s.id, 'approved', now, now
          );
        }
      }

      db.prepare("INSERT OR IGNORE INTO meta VALUES('courses_seeded', 1)").run();
    });
  }

  function getCourses(user) {
    if (user.role === 'Teacher') {
      const courses = db.prepare(`
        SELECT c.*, 
          (SELECT COUNT(*) FROM course_enrollments e WHERE e.course_id=c.id AND e.status='approved') as enrolled_count,
          (SELECT COUNT(*) FROM course_enrollments e WHERE e.course_id=c.id AND e.status='pending') as pending_count
        FROM courses c 
        WHERE c.teacher_id = ?
        ORDER BY c.subject
      `).all(user.id);

      return courses.map(c => ({
        id: c.id,
        subject: c.subject,
        className: c.class_name,
        joinCode: c.join_code,
        isOpen: Boolean(c.is_open),
        enrolledCount: Number(c.enrolled_count),
        pendingCount: Number(c.pending_count),
        createdAt: c.created_at
      }));
    }

    // Student view
    const enrollments = db.prepare(`
      SELECT e.course_id, e.status, e.requested_at, e.responded_at,
             c.subject, c.class_name, u.name as teacher_name
      FROM course_enrollments e
      JOIN courses c ON c.id = e.course_id
      JOIN users u ON u.id = c.teacher_id
      WHERE e.student_id = ?
      ORDER BY e.requested_at DESC
    `).all(user.id);

    return enrollments.map(e => ({
      courseId: e.course_id,
      subject: e.subject,
      className: e.class_name,
      teacherName: e.teacher_name,
      status: e.status,
      requestedAt: e.requested_at,
      respondedAt: e.responded_at
    }));
  }

  function requestJoin(user, rawCode) {
    requireThat(user.role === 'Student', 'Only students can join courses.', 403);
    const code = String(rawCode || '').trim().toUpperCase();
    requireThat(code.length >= 4 && code.length <= 32, 'Enter a valid join code.');

    const course = db.prepare('SELECT * FROM courses WHERE join_code = ?').get(code);
    requireThat(course, 'No class found with that join code. Please check with your teacher.', 404);
    requireThat(course.is_open, 'This class is currently closed to new enrollments.', 400);

    const existing = db.prepare(
      'SELECT * FROM course_enrollments WHERE course_id = ? AND student_id = ?'
    ).get(course.id, user.id);

    if (existing && existing.status === 'approved') {
      throw new ApiError(400, 'You are already enrolled in this class.');
    }

    const now = Date.now();
    transaction(() => {
      db.prepare(`
        INSERT INTO course_enrollments (course_id, student_id, status, requested_at, responded_at)
        VALUES (?, ?, 'pending', ?, NULL)
        ON CONFLICT(course_id, student_id) DO UPDATE SET 
          status = 'pending', requested_at = excluded.requested_at, responded_at = NULL
      `).run(course.id, user.id, now);
      db.prepare("UPDATE meta SET value = value + 1 WHERE key = 'revision'").run();
    });

    const teacher = db.prepare('SELECT name FROM users WHERE id = ?').get(course.teacher_id);
    return {
      courseId: course.id,
      subject: course.subject,
      className: course.class_name,
      teacherName: teacher?.name || 'Teacher',
      status: 'pending',
      requestedAt: now
    };
  }

  function getPendingRequests(user) {
    requireThat(user.role === 'Teacher', 'Only teachers can view enrollment requests.', 403);
    return db.prepare(`
      SELECT e.course_id, e.student_id, e.requested_at,
             c.subject, c.class_name,
             u.name as student_name
      FROM course_enrollments e
      JOIN courses c ON c.id = e.course_id
      JOIN users u ON u.id = e.student_id
      WHERE c.teacher_id = ? AND e.status = 'pending'
      ORDER BY e.requested_at ASC
    `).all(user.id).map(r => ({
      courseId: r.course_id,
      studentId: r.student_id,
      studentName: r.student_name,
      subject: r.subject,
      className: r.class_name,
      requestedAt: r.requested_at
    }));
  }

  function respondRequest(user, { courseId, studentId, action }) {
    requireThat(user.role === 'Teacher', 'Only teachers can approve or reject enrollments.', 403);
    requireThat(['approve', 'reject'].includes(action), 'Action must be approve or reject.');

    const course = db.prepare('SELECT * FROM courses WHERE id = ? AND teacher_id = ?').get(courseId, user.id);
    requireThat(course, 'Course not found or unauthorized.', 404);

    const enrollment = db.prepare(
      'SELECT * FROM course_enrollments WHERE course_id = ? AND student_id = ?'
    ).get(courseId, studentId);
    requireThat(enrollment, 'Enrollment request not found.', 404);
    requireThat(enrollment.status === 'pending', 'This request has already been responded to.', 409);

    const newStatus = action === 'approve' ? 'approved' : 'rejected';
    const now = Date.now();

    transaction(() => {
      db.prepare(`
        UPDATE course_enrollments
        SET status = ?, responded_at = ?
        WHERE course_id = ? AND student_id = ?
      `).run(newStatus, now, courseId, studentId);

      // If approved and the student was previously unassigned, assign them to this course's class_name
      if (action === 'approve') {
        const student = db.prepare('SELECT class_id FROM users WHERE id = ?').get(studentId);
        if (student && student.class_id.startsWith('unassigned-')) {
          db.prepare('UPDATE users SET class_id = ? WHERE id = ?').run(course.class_name, studentId);
        }
      }

      db.prepare("UPDATE meta SET value = value + 1 WHERE key = 'revision'").run();
    });

    return {
      ok: true,
      courseId,
      studentId,
      status: newStatus,
      respondedAt: now
    };
  }

  function regenerateCode(user, courseId) {
    requireThat(user.role === 'Teacher', 'Only teachers can regenerate join codes.', 403);
    const course = db.prepare('SELECT * FROM courses WHERE id = ? AND teacher_id = ?').get(courseId, user.id);
    requireThat(course, 'Course not found or unauthorized.', 404);

    // Generate and write the new code atomically inside the transaction (L4 fix)
    return transaction(() => {
      let nextCode;
      let attempts = 0;
      while (!nextCode && attempts < 10) {
        attempts++;
        const candidate = generateJoinCode(course.subject.slice(0, 3));
        const clash = db.prepare('SELECT id FROM courses WHERE join_code = ?').get(candidate);
        if (!clash) nextCode = candidate;
      }
      requireThat(nextCode, 'Could not generate a unique code. Try again.');
      db.prepare('UPDATE courses SET join_code = ? WHERE id = ?').run(nextCode, courseId);
      db.prepare("UPDATE meta SET value = value + 1 WHERE key = 'revision'").run();
      return { courseId, joinCode: nextCode };
    });
  }

  function toggleOpen(user, courseId, isOpen) {
    requireThat(user.role === 'Teacher', 'Only teachers can change enrollment state.', 403);
    const course = db.prepare('SELECT * FROM courses WHERE id = ? AND teacher_id = ?').get(courseId, user.id);
    requireThat(course, 'Course not found or unauthorized.', 404);

    const openVal = isOpen ? 1 : 0;
    transaction(() => {
      db.prepare('UPDATE courses SET is_open = ? WHERE id = ?').run(openVal, courseId);
      db.prepare("UPDATE meta SET value = value + 1 WHERE key = 'revision'").run();
    });

    return { courseId, isOpen: Boolean(openVal) };
  }

  function createCourse(user, { subject, className }) {
    requireThat(user.role === 'Teacher', 'Only teachers can create classes.', 403);
    const cleanSubj = String(subject || '').trim();
    const cleanClass = String(className || '').trim();
    requireThat(cleanSubj.length >= 2 && cleanSubj.length <= 80, 'Enter a valid subject name (2-80 chars).');
    requireThat(cleanClass.length >= 2 && cleanClass.length <= 40, 'Enter a valid class/section name (2-40 chars).');

    const courseId = `course-${cleanSubj.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8)}-${cleanClass.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 6)}-${randomBytes(3).toString('hex')}`;

    // Generate code and write everything atomically (L4 fix)
    const now = Date.now();
    return transaction(() => {
      let joinCode;
      let attempts = 0;
      while (!joinCode && attempts < 15) {
        attempts++;
        const candidate = generateJoinCode(cleanSubj.slice(0, 3));
        const clash = db.prepare('SELECT id FROM courses WHERE join_code = ?').get(candidate);
        if (!clash) joinCode = candidate;
      }
      requireThat(joinCode, 'Could not generate a unique join code. Try again.');

      // Add to teaching_subjects if not present
      db.prepare('INSERT OR IGNORE INTO teaching_subjects VALUES (?, ?)').run(user.id, cleanSubj);

      db.prepare('INSERT INTO courses VALUES (?, ?, ?, ?, ?, 1, ?)').run(
        courseId, user.id, cleanSubj, cleanClass, joinCode, now
      );
      db.prepare("UPDATE meta SET value = value + 1 WHERE key = 'revision'").run();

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

  return {
    getCourses,
    requestJoin,
    getPendingRequests,
    respondRequest,
    regenerateCode,
    toggleOpen,
    createCourse
  };
}
