import { randomUUID } from 'node:crypto';
import { requireThat } from './validation.mjs';

const MAX_SUBMISSION_BYTES = 8 * 1024 * 1024;

export async function createSubmissions(db) {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS assignment_submissions(
      assignment_id TEXT NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
      student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL CHECK(status IN ('submitted', 'graded')),
      notes TEXT NOT NULL DEFAULT '',
      file_name TEXT NOT NULL DEFAULT '',
      mime_type TEXT NOT NULL DEFAULT 'application/octet-stream',
      file_size BIGINT NOT NULL DEFAULT 0,
      content BLOB,
      score REAL,
      max_score REAL NOT NULL DEFAULT 100,
      rubric TEXT NOT NULL DEFAULT '[]',
      feedback TEXT NOT NULL DEFAULT '',
      submitted_at BIGINT NOT NULL,
      graded_at BIGINT,
      PRIMARY KEY (assignment_id, student_id)
    );
    CREATE INDEX IF NOT EXISTS idx_submissions_student ON assignment_submissions(student_id);
  `);

  async function listSubmissions(user) {
    if (user.role === 'Student') {
      const rows = await db.all(
        `SELECT s.assignment_id, s.student_id, s.status, s.notes, s.file_name, s.mime_type, s.file_size,
                s.score, s.max_score, s.rubric, s.feedback, s.submitted_at, s.graded_at,
                a.data AS assignment_data, a.class_id, u.name AS teacher_name
         FROM assignment_submissions s
         JOIN assignments a ON a.id = s.assignment_id
         JOIN users u ON u.id = a.owner_id
         WHERE s.student_id = ?
         ORDER BY s.submitted_at DESC`,
        user.id
      );
      return rows.map(r => {
        const assign = JSON.parse(r.assignment_data);
        return {
          assignmentId: r.assignment_id,
          assignmentTitle: assign.title,
          subject: assign.subject,
          className: assign.className || r.class_id || 'CS 2A',
          teacherName: r.teacher_name,
          studentId: r.student_id,
          status: r.status,
          notes: r.notes,
          fileName: r.file_name,
          fileSize: Number(r.file_size),
          score: r.score === null || r.score === undefined ? null : Number(r.score),
          maxScore: Number(r.max_score),
          rubric: JSON.parse(r.rubric || '[]'),
          feedback: r.feedback,
          submittedAt: Number(r.submitted_at),
          gradedAt: r.graded_at === null || r.graded_at === undefined ? null : Number(r.graded_at)
        };
      });
    }

    const rows = await db.all(
      `SELECT s.assignment_id, s.student_id, s.status, s.notes, s.file_name, s.mime_type, s.file_size,
              s.score, s.max_score, s.rubric, s.feedback, s.submitted_at, s.graded_at,
              a.data AS assignment_data, a.class_id, u.name AS student_name, u.roll_no
       FROM assignment_submissions s
       JOIN assignments a ON a.id = s.assignment_id
       JOIN users u ON u.id = s.student_id
       WHERE a.owner_id = ?
       ORDER BY s.submitted_at DESC`,
      user.id
    );
    return rows.map(r => {
      const assign = JSON.parse(r.assignment_data);
      return {
        assignmentId: r.assignment_id,
        assignmentTitle: assign.title,
        subject: assign.subject,
        className: assign.className || r.class_id || 'CS 2A',
        studentId: r.student_id,
        studentName: r.student_name,
        rollNo: r.roll_no || r.student_id,
        status: r.status,
        notes: r.notes,
        fileName: r.file_name,
        fileSize: Number(r.file_size),
        score: r.score === null || r.score === undefined ? null : Number(r.score),
        maxScore: Number(r.max_score),
        rubric: JSON.parse(r.rubric || '[]'),
        feedback: r.feedback,
        submittedAt: Number(r.submitted_at),
        gradedAt: r.graded_at === null || r.graded_at === undefined ? null : Number(r.graded_at)
      };
    });
  }

  async function submitWork(user, body, notifyFn) {
    requireThat(user.role === 'Student', 'Only students can submit assignments.', 403);
    const assignmentId = typeof body?.assignmentId === 'string' ? body.assignmentId.trim() : '';
    const notes = typeof body?.notes === 'string' ? body.notes.trim().slice(0, 4000) : '';
    const fileName = typeof body?.fileName === 'string' ? body.fileName.trim().slice(0, 180) : '';
    const contentBase64 = typeof body?.contentBase64 === 'string' ? body.contentBase64 : '';
    const rawMime = typeof body?.mimeType === 'string' ? body.mimeType.trim() : '';

    requireThat(assignmentId.length > 0, 'Assignment ID is required.');
    requireThat(notes.length > 0 || contentBase64.length > 0, 'Provide submission notes or attach a file.');

    const assignRow = await db.get('SELECT * FROM assignments WHERE id = ?', assignmentId);
    requireThat(assignRow, 'Assignment not found.', 404);
    const assign = JSON.parse(assignRow.data);

    // Check student access (matching class or approved course or direct recipient)
    const norm = v => String(v || '').replace(/\s+/g, '').toUpperCase();
    const sameClass = norm(user.class_id) === norm(assignRow.class_id);
    const enrolled = await db.get(
      `SELECT 1 FROM course_enrollments e JOIN courses c ON c.id = e.course_id
       WHERE e.student_id = ? AND e.status = 'approved' AND c.teacher_id = ?
         AND REPLACE(UPPER(c.class_name), ' ', '') = REPLACE(UPPER(?), ' ', '')`,
      user.id,
      assignRow.owner_id,
      assignRow.class_id
    );
    requireThat(sameClass || enrolled, 'You are not enrolled in this assignment’s class.', 403);
    if (assign.audience === 'Selected students') {
      const rec = await db.get('SELECT 1 FROM recipients WHERE assignment_id = ? AND student_id = ?', assignmentId, user.id);
      requireThat(rec, 'This assignment is not assigned to you.', 403);
    }

    let buffer = null;
    let safeName = '';
    let mimeType = 'application/octet-stream';
    if (contentBase64) {
      buffer = Buffer.from(contentBase64, 'base64');
      requireThat(buffer.length > 0 && buffer.length <= MAX_SUBMISSION_BYTES, 'Attachment must be between 1 byte and 8 MB.');
      safeName = (fileName || 'submission.bin').replace(/[\r\n"\\/]+/g, '_');
      const ALLOWED_MIME = new Set([
        'application/pdf', 'text/plain', 'image/png', 'image/jpeg',
        'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/zip'
      ]);
      mimeType = ALLOWED_MIME.has(rawMime) ? rawMime : 'application/octet-stream';
    }

    const now = Date.now();
    await db.transaction(async () => {
      await db.run(
        `INSERT INTO assignment_submissions
          (assignment_id, student_id, status, notes, file_name, mime_type, file_size, content, submitted_at)
         VALUES (?, ?, 'submitted', ?, ?, ?, ?, ?, ?)
         ON CONFLICT(assignment_id, student_id) DO UPDATE SET
           status = 'submitted', notes = excluded.notes, file_name = excluded.file_name,
           mime_type = excluded.mime_type, file_size = excluded.file_size, content = excluded.content,
           submitted_at = excluded.submitted_at`,
        assignmentId,
        user.id,
        notes,
        safeName,
        mimeType,
        buffer ? buffer.length : 0,
        buffer,
        now
      );
      await db.run("UPDATE meta SET value = value + 1 WHERE key = 'revision'");
    });

    if (notifyFn) {
      await notifyFn(assignRow.owner_id, {
        kind: 'submission',
        title: `New submission: ${assign.title}`,
        detail: `${user.name} (${user.roll_no || user.id}) submitted work for ${assign.subject}.`,
        dest: 'Deadlines Manager'
      });
    }

    return { ok: true, assignmentId, status: 'submitted', submittedAt: now };
  }

  async function gradeSubmission(user, assignmentId, studentId, body, notifyFn) {
    requireThat(user.role === 'Teacher', 'Only teachers can grade submissions.', 403);
    const assignRow = await db.get('SELECT * FROM assignments WHERE id = ? AND owner_id = ?', assignmentId, user.id);
    requireThat(assignRow, 'Assignment not found or unauthorized.', 404);
    const existing = await db.get(
      'SELECT * FROM assignment_submissions WHERE assignment_id = ? AND student_id = ?',
      assignmentId,
      studentId
    );
    requireThat(existing, 'Submission not found.', 404);

    const maxScore = Number(body?.maxScore ?? 100);
    const score = Number(body?.score);
    const feedback = typeof body?.feedback === 'string' ? body.feedback.trim().slice(0, 2000) : '';
    const rubricRaw = Array.isArray(body?.rubric) ? body.rubric : [];
    const rubric = rubricRaw
      .filter(r => r && typeof r.criterion === 'string' && r.criterion.trim())
      .map(r => ({
        criterion: r.criterion.trim().slice(0, 80),
        score: Number(r.score ?? 0),
        max: Number(r.max ?? 10)
      }))
      .slice(0, 10);

    requireThat(Number.isFinite(maxScore) && maxScore > 0 && maxScore <= 500, 'Max score must be between 1 and 500.');
    requireThat(Number.isFinite(score) && score >= 0 && score <= maxScore, `Score must be between 0 and ${maxScore}.`);

    const now = Date.now();
    await db.transaction(async () => {
      await db.run(
        `UPDATE assignment_submissions
         SET status = 'graded', score = ?, max_score = ?, rubric = ?, feedback = ?, graded_at = ?
         WHERE assignment_id = ? AND student_id = ?`,
        score,
        maxScore,
        JSON.stringify(rubric),
        feedback,
        now,
        assignmentId,
        studentId
      );
      await db.run("UPDATE meta SET value = value + 1 WHERE key = 'revision'");
    });

    const assign = JSON.parse(assignRow.data);
    if (notifyFn) {
      await notifyFn(studentId, {
        kind: 'feedback',
        title: `Graded: ${assign.title}`,
        detail: `Score ${score}/${maxScore}${feedback ? ` · ${feedback.slice(0, 60)}` : ''}`,
        dest: 'Deadlines'
      });
    }

    return { ok: true, assignmentId, studentId, status: 'graded', score, maxScore, rubric, feedback, gradedAt: now };
  }

  async function downloadAttachment(user, assignmentId, studentId) {
    const assignRow = await db.get('SELECT owner_id FROM assignments WHERE id = ?', assignmentId);
    requireThat(assignRow, 'Assignment not found.', 404);
    if (user.role === 'Student') {
      requireThat(user.id === studentId, 'You can only download your own submission.', 403);
    } else {
      requireThat(assignRow.owner_id === user.id, 'Unauthorized.', 403);
    }
    const row = await db.get(
      'SELECT file_name, mime_type, content FROM assignment_submissions WHERE assignment_id = ? AND student_id = ?',
      assignmentId,
      studentId
    );
    requireThat(row && row.content, 'No file attached to this submission.', 404);
    return { fileName: row.file_name, mimeType: row.mime_type, content: Buffer.from(row.content) };
  }

  return {
    listSubmissions,
    submitWork,
    gradeSubmission,
    downloadAttachment
  };
}
