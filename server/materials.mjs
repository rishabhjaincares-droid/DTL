import { randomUUID } from 'node:crypto';
import { subjects } from '../src/data.ts';
import { requireThat } from './validation.mjs';

const MAX_FILE_BYTES = 8 * 1024 * 1024;

export async function createMaterials(db) {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS study_materials(
      id TEXT PRIMARY KEY,
      teacher_id TEXT NOT NULL REFERENCES users(id),
      subject TEXT NOT NULL,
      class_name TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      file_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      file_size BIGINT NOT NULL,
      content BLOB NOT NULL,
      created_at BIGINT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_study_materials_teacher ON study_materials(teacher_id);
  `);

  if (!(await db.get("SELECT value FROM meta WHERE key='materials_seeded'"))) {
    await db.transaction(async () => {
      const now = Date.now();
      const samples = [
        {
          id: 'mat-ds-trees',
          teacherId: 'MC',
          subject: subjects[0],
          className: 'CS 2A',
          title: 'Trees & Graph Traversal Notes',
          description: 'Concise summary of BFS, DFS, binary search trees, and time complexities.',
          fileName: 'trees-and-graphs-notes.txt',
          mimeType: 'text/plain; charset=utf-8',
          text: 'Data Structures — Trees & Graph Traversal\n\n1. BFS uses a queue and finds shortest paths in unweighted graphs.\n2. DFS uses a stack/recursion and is ideal for topological sort and cycle detection.\n3. Balanced BST operations run in O(log n) time.\n'
        },
        {
          id: 'mat-ma-prob',
          teacherId: 'DL',
          subject: subjects[2],
          className: 'CS 2A',
          title: 'Probability & Bayes Theorem Sheet',
          description: 'Formula sheet and worked examples for Unit 4.',
          fileName: 'probability-formula-sheet.txt',
          mimeType: 'text/plain; charset=utf-8',
          text: 'Mathematics IV — Probability & Bayes Theorem\n\nP(A|B) = P(B|A) * P(A) / P(B)\n\nReview exercises 4.1–4.8 before Friday.\n'
        }
      ];

      for (const s of samples) {
        const buf = Buffer.from(s.text, 'utf8');
        await db.run(
          'INSERT INTO study_materials VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT (id) DO NOTHING',
          s.id,
          s.teacherId,
          s.subject,
          s.className,
          s.title,
          s.description,
          s.fileName,
          s.mimeType,
          buf.length,
          buf,
          now
        );
      }

      await db.run("INSERT INTO meta VALUES('materials_seeded', 1) ON CONFLICT (key) DO NOTHING");
    });
  }

  function normalizeRow(row) {
    return {
      id: row.id,
      teacherId: row.teacherId,
      teacherName: row.teacherName,
      subject: row.subject,
      className: row.className,
      title: row.title,
      description: row.description,
      fileName: row.fileName,
      mimeType: row.mimeType,
      fileSize: Number(row.fileSize),
      createdAt: Number(row.createdAt)
    };
  }

  async function listMaterials(user) {
    if (user.role === 'Teacher') {
      const rows = await db.all(
        `SELECT m.id, m.teacher_id AS "teacherId", u.name AS "teacherName", m.subject, m.class_name AS "className",
                m.title, m.description, m.file_name AS "fileName", m.mime_type AS "mimeType",
                m.file_size AS "fileSize", m.created_at AS "createdAt"
         FROM study_materials m
         JOIN users u ON u.id = m.teacher_id
         WHERE m.teacher_id = ?
         ORDER BY m.created_at DESC`,
        user.id
      );
      return rows.map(normalizeRow);
    }

    const rows = await db.all(
      `SELECT DISTINCT m.id, m.teacher_id AS "teacherId", u.name AS "teacherName", m.subject, m.class_name AS "className",
              m.title, m.description, m.file_name AS "fileName", m.mime_type AS "mimeType",
              m.file_size AS "fileSize", m.created_at AS "createdAt"
       FROM study_materials m
       JOIN users u ON u.id = m.teacher_id
       WHERE EXISTS (
         SELECT 1 FROM course_enrollments e
         JOIN courses c ON c.id = e.course_id
         WHERE e.student_id = ?
           AND e.status = 'approved'
           AND c.teacher_id = m.teacher_id
           AND REPLACE(c.class_name, ' ', '') = REPLACE(m.class_name, ' ', '')
       )
       ORDER BY m.created_at DESC`,
      user.id
    );
    return rows.map(normalizeRow);
  }

  async function uploadMaterial(user, body) {
    requireThat(user.role === 'Teacher', 'Only teachers can upload study materials.', 403);
    const title = typeof body?.title === 'string' ? body.title.trim() : '';
    const subject = typeof body?.subject === 'string' ? body.subject.trim() : '';
    const className = typeof body?.className === 'string' ? body.className.trim() : '';
    const description = typeof body?.description === 'string' ? body.description.trim() : '';
    const fileName = typeof body?.fileName === 'string' ? body.fileName.trim() : '';
    const ALLOWED_MIME = new Set([
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'text/plain',
      'image/png',
      'image/jpeg',
      'image/gif',
      'image/webp'
    ]);
    const rawMime = typeof body?.mimeType === 'string' ? body.mimeType.trim() : '';
    const mimeType = ALLOWED_MIME.has(rawMime) ? rawMime : 'application/octet-stream';
    const contentBase64 = typeof body?.contentBase64 === 'string' ? body.contentBase64 : '';

    requireThat(title.length >= 2 && title.length <= 120, 'Enter a title (2–120 characters).');
    requireThat(subject.length >= 2 && subject.length <= 80, 'Select or enter a valid subject.');
    requireThat(className.length >= 2 && className.length <= 40, 'Select or enter a valid class.');
    requireThat(fileName.length >= 1 && fileName.length <= 180, 'Attach a valid file.');
    requireThat(contentBase64.length > 0, 'File content is required.');

    const buffer = Buffer.from(contentBase64, 'base64');
    requireThat(buffer.length > 0 && buffer.length <= MAX_FILE_BYTES, 'File must be between 1 byte and 8 MB.');

    const id = randomUUID();
    const createdAt = Date.now();
    const safeName = fileName.replace(/[\r\n"\\/]+/g, '_');

    await db.run(
      'INSERT INTO study_materials VALUES(?,?,?,?,?,?,?,?,?,?,?)',
      id,
      user.id,
      subject,
      className,
      title,
      description.slice(0, 500),
      safeName,
      mimeType,
      buffer.length,
      buffer,
      createdAt
    );

    return {
      id,
      teacherId: user.id,
      teacherName: user.name,
      subject,
      className,
      title,
      description: description.slice(0, 500),
      fileName: safeName,
      mimeType,
      fileSize: buffer.length,
      createdAt
    };
  }

  async function deleteMaterial(user, id) {
    requireThat(user.role === 'Teacher', 'Only teachers can delete study materials.', 403);
    const existing = await db.get('SELECT teacher_id FROM study_materials WHERE id = ?', id);
    requireThat(existing, 'Study material not found.', 404);
    requireThat(existing.teacher_id === user.id, 'You can only delete your own study materials.', 403);
    await db.run('DELETE FROM study_materials WHERE id = ?', id);
    return { ok: true };
  }

  async function downloadMaterial(user, id) {
    const row = await db.get('SELECT * FROM study_materials WHERE id = ?', id);
    requireThat(row, 'Study material not found.', 404);

    if (user.role === 'Teacher') {
      requireThat(row.teacher_id === user.id, 'You do not have access to this study material.', 403);
    } else {
      const enrolled = await db.get(
        `SELECT 1 FROM course_enrollments e
         JOIN courses c ON c.id = e.course_id
         WHERE e.student_id = ?
           AND e.status = 'approved'
           AND c.teacher_id = ?
           AND REPLACE(c.class_name, ' ', '') = REPLACE(?, ' ', '')`,
        user.id,
        row.teacher_id,
        row.class_name
      );
      requireThat(enrolled, 'You are not enrolled with the teacher for this class.', 403);
    }

    return {
      fileName: row.file_name,
      mimeType: row.mime_type,
      content: Buffer.from(row.content)
    };
  }

  return {
    listMaterials,
    uploadMaterial,
    deleteMaterial,
    downloadMaterial
  };
}
