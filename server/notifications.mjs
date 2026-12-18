import { randomUUID } from 'node:crypto';
import { requireThat } from './validation.mjs';

export async function createNotificationsAndInterventions(db) {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS notifications(
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      title TEXT NOT NULL,
      detail TEXT NOT NULL,
      dest TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at BIGINT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, created_at);

    CREATE TABLE IF NOT EXISTS teacher_interventions(
      id TEXT PRIMARY KEY,
      teacher_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      subject TEXT NOT NULL,
      note TEXT NOT NULL,
      follow_up_date TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('open', 'checked_in', 'resolved')),
      outcome TEXT NOT NULL DEFAULT '',
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_interventions_teacher ON teacher_interventions(teacher_id);
  `);

  async function pushNotification(userId, { kind = 'info', title, detail, dest = 'Dashboard' }) {
    if (!userId || !title) return;
    await db.run(
      'INSERT INTO notifications VALUES(?,?,?,?,?,?,0,?)',
      randomUUID(),
      userId,
      kind,
      String(title).slice(0, 140),
      String(detail || '').slice(0, 240),
      dest,
      Date.now()
    );
  }

  async function pushToClass(teacherId, className, payload) {
    const cleanClass = String(className || '').replace(/\s+/g, '').toUpperCase();
    const students = await db.all(
      `SELECT DISTINCT u.id FROM users u
       WHERE u.role = 'Student' AND (
         REPLACE(UPPER(u.class_id), ' ', '') = ?
         OR u.id IN (
           SELECT e.student_id FROM course_enrollments e
           JOIN courses c ON c.id = e.course_id
           WHERE c.teacher_id = ? AND e.status = 'approved'
             AND REPLACE(UPPER(c.class_name), ' ', '') = ?
         )
       )`,
      cleanClass,
      teacherId,
      cleanClass
    );
    for (const s of students) {
      await pushNotification(s.id, payload);
    }
  }

  async function listNotifications(user) {
    const rows = await db.all(
      'SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 30',
      user.id
    );
    return rows.map(r => ({
      id: r.id,
      kind: r.kind,
      title: r.title,
      detail: r.detail,
      dest: r.dest,
      read: Boolean(r.is_read),
      createdAt: Number(r.created_at)
    }));
  }

  async function markRead(user, id) {
    if (id) {
      await db.run('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?', id, user.id);
    } else {
      await db.run('UPDATE notifications SET is_read = 1 WHERE user_id = ?', user.id);
    }
    return { ok: true };
  }

  async function listInterventions(user) {
    requireThat(user.role === 'Teacher', 'Only teachers can manage interventions.', 403);
    const rows = await db.all(
      `SELECT i.*, u.name AS student_name, u.roll_no
       FROM teacher_interventions i
       JOIN users u ON u.id = i.student_id
       WHERE i.teacher_id = ?
       ORDER BY i.updated_at DESC`,
      user.id
    );
    return rows.map(r => ({
      id: r.id,
      studentId: r.student_id,
      studentName: r.student_name,
      rollNo: r.roll_no || r.student_id,
      subject: r.subject,
      note: r.note,
      followUpDate: r.follow_up_date,
      status: r.status,
      outcome: r.outcome,
      createdAt: Number(r.created_at),
      updatedAt: Number(r.updated_at)
    }));
  }

  async function createIntervention(user, body) {
    requireThat(user.role === 'Teacher', 'Only teachers can create interventions.', 403);
    const studentId = typeof body?.studentId === 'string' ? body.studentId.trim() : '';
    const subject = typeof body?.subject === 'string' ? body.subject.trim() : '';
    const note = typeof body?.note === 'string' ? body.note.trim().slice(0, 500) : '';
    const followUpDate = typeof body?.followUpDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.followUpDate)
      ? body.followUpDate
      : new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);

    requireThat(studentId.length > 0, 'Student ID is required.');
    requireThat(subject.length >= 2 && subject.length <= 80, 'Subject is required.');
    requireThat(note.length >= 2, 'Check-in note is required.');

    const student = await db.get("SELECT id, name, roll_no FROM users WHERE id = ? AND role = 'Student'", studentId);
    requireThat(student, 'Student not found.', 404);

    const id = randomUUID();
    const now = Date.now();
    await db.transaction(async () => {
      await db.run(
        'INSERT INTO teacher_interventions VALUES(?,?,?,?,?,?,?,?,?,?)',
        id,
        user.id,
        studentId,
        subject,
        note,
        followUpDate,
        'open',
        '',
        now,
        now
      );
      await pushNotification(studentId, {
        kind: 'intervention',
        title: `Academic check-in scheduled (${subject})`,
        detail: `${user.name}: ${note}`,
        dest: 'Deadlines'
      });
    });

    return {
      id,
      studentId,
      studentName: student.name,
      rollNo: student.roll_no || student.id,
      subject,
      note,
      followUpDate,
      status: 'open',
      outcome: '',
      createdAt: now,
      updatedAt: now
    };
  }

  async function updateIntervention(user, id, body) {
    requireThat(user.role === 'Teacher', 'Only teachers can update interventions.', 403);
    const existing = await db.get('SELECT * FROM teacher_interventions WHERE id = ? AND teacher_id = ?', id, user.id);
    requireThat(existing, 'Intervention not found.', 404);

    const status = ['open', 'checked_in', 'resolved'].includes(body?.status) ? body.status : existing.status;
    const outcome = typeof body?.outcome === 'string' ? body.outcome.trim().slice(0, 500) : existing.outcome;
    const followUpDate = typeof body?.followUpDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.followUpDate)
      ? body.followUpDate
      : existing.follow_up_date;

    const now = Date.now();
    await db.run(
      'UPDATE teacher_interventions SET status = ?, outcome = ?, follow_up_date = ?, updated_at = ? WHERE id = ?',
      status,
      outcome,
      followUpDate,
      now,
      id
    );

    return { ok: true, id, status, outcome, followUpDate, updatedAt: now };
  }

  return {
    pushNotification,
    pushToClass,
    listNotifications,
    markRead,
    listInterventions,
    createIntervention,
    updateIntervention
  };
}
