import { randomUUID } from 'node:crypto';
import { initialPapers, subjects } from '../src/data.ts';
import { requireThat } from './validation.mjs';

const MAX_PDF_BYTES = 8 * 1024 * 1024;

function escapePdfText(value) {
  return String(value).replace(/[()\\]/g, '\\$&').replace(/[^\x20-\x7E]/g, ' ');
}

function buildSamplePdf(title, subtitle, bodyLines) {
  const lines = [
    'BT',
    '/F1 16 Tf',
    '54 740 Td',
    `(${escapePdfText(title)}) Tj`,
    '/F1 11 Tf',
    '0 -22 Td',
    `(${escapePdfText(subtitle)}) Tj`,
    '0 -24 Td'
  ];
  for (const line of bodyLines) {
    lines.push(`(${escapePdfText(line)}) Tj`);
    lines.push('0 -18 Td');
  }
  lines.push('ET');
  const stream = lines.join('\n');

  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n',
    `4 0 obj << /Length ${Buffer.byteLength(stream, 'utf8')} >>\nstream\n${stream}\nendstream\nendobj\n`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n'
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefPos = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}

function ownerForSubject(subject) {
  if (subject === subjects[0] || subject === subjects[1]) return 'MC';
  if (subject === subjects[2]) return 'DL';
  if (subject === subjects[3]) return 'SP';
  return 'JW';
}

export async function createPapers(db) {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS papers(
      id TEXT PRIMARY KEY,
      teacher_id TEXT NOT NULL REFERENCES users(id),
      subject TEXT NOT NULL,
      class_name TEXT NOT NULL,
      title TEXT NOT NULL,
      year TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('Previous year', 'Recent test')),
      completed INTEGER NOT NULL CHECK(completed IN (0, 1)),
      released INTEGER NOT NULL CHECK(released IN (0, 1)),
      file_name TEXT NOT NULL,
      mime_type TEXT NOT NULL DEFAULT 'application/pdf',
      file_size BIGINT NOT NULL,
      content BLOB NOT NULL,
      created_at BIGINT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS paper_reviews(
      paper_id TEXT NOT NULL REFERENCES papers(id) ON DELETE CASCADE,
      student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      scores TEXT NOT NULL,
      updated_at BIGINT NOT NULL,
      PRIMARY KEY (paper_id, student_id)
    );
    CREATE INDEX IF NOT EXISTS idx_papers_teacher ON papers(teacher_id);
  `);

  if (!(await db.get("SELECT value FROM meta WHERE key='papers_seeded'"))) {
    await db.transaction(async () => {
      const now = Date.now();
      for (const p of initialPapers) {
        const teacherId = ownerForSubject(p.subject);
        const fileName = `${p.subject.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${p.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${p.year}.pdf`;
        const pdf = buildSamplePdf(
          `${p.subject} - ${p.title} (${p.year})`,
          `Scholarly Academic Portal · Class CS 2A · ${p.type}`,
          [
            'Instructions: Attempt all sections. Show steps for full credit.',
            'Q1 [10 Marks] Core definitions and fundamental invariants.',
            'Q2 [15 Marks] Trace and analyze time/space complexity on sample input.',
            'Q3 [15 Marks] Design & implement an optimal algorithm with edge cases.',
            'Q4 [10 Marks] Application problem and short diagnostic justification.'
          ]
        );
        await db.run(
          'INSERT INTO papers VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT (id) DO NOTHING',
          p.id,
          teacherId,
          p.subject,
          p.className || 'CS 2A',
          p.title,
          p.year,
          p.type,
          p.completed ? 1 : 0,
          p.released ? 1 : 0,
          fileName,
          'application/pdf',
          pdf.length,
          pdf,
          now
        );
      }
      await db.run("INSERT INTO meta VALUES('papers_seeded', 1) ON CONFLICT (key) DO NOTHING");
    });
  }

  function mapRow(row) {
    return {
      id: row.id,
      teacherId: row.teacher_id,
      teacherName: row.teacher_name,
      subject: row.subject,
      className: row.class_name,
      title: row.title,
      year: row.year,
      type: row.type,
      completed: Boolean(row.completed),
      released: Boolean(row.released),
      file: row.file_name,
      fileSize: Number(row.file_size),
      createdAt: Number(row.created_at)
    };
  }

  async function listPapers(user) {
    if (user.role === 'Teacher') {
      const rows = await db.all(
        `SELECT p.id, p.teacher_id, u.name AS teacher_name, p.subject, p.class_name,
                p.title, p.year, p.type, p.completed, p.released, p.file_name, p.file_size, p.created_at
         FROM papers p
         JOIN users u ON u.id = p.teacher_id
         WHERE p.teacher_id = ?
         ORDER BY p.created_at DESC`,
        user.id
      );
      return rows.map(mapRow);
    }

    const rows = await db.all(
      `SELECT DISTINCT p.id, p.teacher_id, u.name AS teacher_name, p.subject, p.class_name,
              p.title, p.year, p.type, p.completed, p.released, p.file_name, p.file_size, p.created_at
       FROM papers p
       JOIN users u ON u.id = p.teacher_id
       WHERE p.type = 'Previous year'
          OR EXISTS (
            SELECT 1 FROM course_enrollments e
            JOIN courses c ON c.id = e.course_id
            WHERE e.student_id = ?
              AND e.status = 'approved'
              AND c.teacher_id = p.teacher_id
              AND REPLACE(c.class_name, ' ', '') = REPLACE(p.class_name, ' ', '')
          )
          OR REPLACE(?, ' ', '') = REPLACE(p.class_name, ' ', '')
       ORDER BY p.created_at DESC`,
      user.id,
      user.class_id
    );
    return rows.map(mapRow);
  }

  async function uploadPaper(user, body) {
    requireThat(user.role === 'Teacher', 'Only teachers can upload question papers.', 403);
    const title = typeof body?.title === 'string' ? body.title.trim() : '';
    const subject = typeof body?.subject === 'string' ? body.subject.trim() : '';
    const className = typeof body?.className === 'string' ? body.className.trim() : '';
    const year = typeof body?.year === 'string' ? body.year.trim() : String(body?.year ?? '').trim();
    const type = body?.type === 'Previous year' ? 'Previous year' : body?.type === 'Recent test' ? 'Recent test' : '';
    const completed = type === 'Previous year' ? true : Boolean(body?.completed);
    const released = type === 'Previous year' ? true : completed && Boolean(body?.released);
    const fileName = typeof body?.fileName === 'string' ? body.fileName.trim() : '';
    const contentBase64 = typeof body?.contentBase64 === 'string' ? body.contentBase64 : '';

    requireThat(title.length >= 2 && title.length <= 120, 'Enter a valid test name (2-120 characters).');
    requireThat(subject.length >= 2 && subject.length <= 80, 'Select a valid subject.');
    requireThat(className.length >= 2 && className.length <= 40, 'Select a valid class.');
    requireThat(/^\d{4}$/.test(year) && Number(year) >= 2000 && Number(year) <= 2100, 'Enter a valid 4-digit year.');
    requireThat(type !== '', 'Paper type must be Previous year or Recent test.');
    requireThat(fileName.length >= 1 && fileName.length <= 180, 'Attach a valid PDF file.');
    requireThat(contentBase64.length > 0, 'PDF file content is required.');

    const buffer = Buffer.from(contentBase64, 'base64');
    requireThat(buffer.length >= 5 && buffer.length <= MAX_PDF_BYTES, 'PDF must be between 5 bytes and 8 MB.');
    requireThat(buffer.subarray(0, 5).toString('ascii') === '%PDF-', 'Uploaded file is not a valid PDF document.');

    const id = randomUUID();
    const createdAt = Date.now();
    const safeName = fileName.replace(/[\r\n"\\/]+/g, '_');

    await db.transaction(async () => {
      await db.run(
        'INSERT INTO papers VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        id,
        user.id,
        subject,
        className,
        title,
        year,
        type,
        completed ? 1 : 0,
        released ? 1 : 0,
        safeName,
        'application/pdf',
        buffer.length,
        buffer,
        createdAt
      );
      await db.run("UPDATE meta SET value = value + 1 WHERE key = 'revision'");
    });

    return {
      id,
      teacherId: user.id,
      teacherName: user.name,
      subject,
      className,
      title,
      year,
      type,
      completed,
      released,
      file: safeName,
      fileSize: buffer.length,
      createdAt
    };
  }

  async function updatePaper(user, id, patch) {
    requireThat(user.role === 'Teacher', 'Only teachers can update paper release settings.', 403);
    const existing = await db.get('SELECT * FROM papers WHERE id = ?', id);
    requireThat(existing, 'Question paper not found.', 404);
    requireThat(existing.teacher_id === user.id, 'You can only update your own question papers.', 403);

    const nextCompleted = patch?.completed !== undefined ? Boolean(patch.completed) : Boolean(existing.completed);
    const nextReleased =
      existing.type === 'Previous year'
        ? true
        : nextCompleted && (patch?.released !== undefined ? Boolean(patch.released) : Boolean(existing.released));

    await db.transaction(async () => {
      await db.run(
        'UPDATE papers SET completed = ?, released = ? WHERE id = ?',
        nextCompleted ? 1 : 0,
        nextReleased ? 1 : 0,
        id
      );
      await db.run("UPDATE meta SET value = value + 1 WHERE key = 'revision'");
    });

    const row = await db.get(
      `SELECT p.id, p.teacher_id, u.name AS teacher_name, p.subject, p.class_name,
              p.title, p.year, p.type, p.completed, p.released, p.file_name, p.file_size, p.created_at
       FROM papers p JOIN users u ON u.id = p.teacher_id WHERE p.id = ?`,
      id
    );
    return mapRow(row);
  }

  async function deletePaper(user, id) {
    requireThat(user.role === 'Teacher', 'Only teachers can delete question papers.', 403);
    const existing = await db.get('SELECT teacher_id FROM papers WHERE id = ?', id);
    requireThat(existing, 'Question paper not found.', 404);
    requireThat(existing.teacher_id === user.id, 'You can only delete your own question papers.', 403);
    await db.transaction(async () => {
      await db.run('DELETE FROM papers WHERE id = ?', id);
      await db.run("UPDATE meta SET value = value + 1 WHERE key = 'revision'");
    });
    return { ok: true };
  }

  async function assertStudentPaperAccess(user, row) {
    if (row.type === 'Previous year') return;
    const sameClass = user.class_id.replace(/\s+/g, '') === row.class_name.replace(/\s+/g, '');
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
    requireThat(sameClass || enrolled, 'You are not enrolled in this class.', 403);
    requireThat(Boolean(row.completed) && Boolean(row.released), 'This test paper is locked until your teacher releases it.', 403);
  }

  async function downloadPaper(user, id) {
    const row = await db.get('SELECT * FROM papers WHERE id = ?', id);
    requireThat(row, 'Question paper not found.', 404);
    if (user.role === 'Teacher') {
      requireThat(row.teacher_id === user.id, 'You do not have access to this paper.', 403);
    } else {
      await assertStudentPaperAccess(user, row);
    }
    return {
      fileName: row.file_name,
      mimeType: row.mime_type,
      content: Buffer.from(row.content)
    };
  }

  async function getReview(user, paperId) {
    const row = await db.get('SELECT scores, updated_at FROM paper_reviews WHERE paper_id = ? AND student_id = ?', paperId, user.id);
    return {
      paperId,
      scores: row ? JSON.parse(row.scores) : null,
      updatedAt: row?.updated_at === null || row?.updated_at === undefined ? null : Number(row.updated_at)
    };
  }

  async function saveReview(user, paperId, scores) {
    const paper = await db.get('SELECT * FROM papers WHERE id = ?', paperId);
    requireThat(paper, 'Question paper not found.', 404);
    if (user.role === 'Student') await assertStudentPaperAccess(user, paper);
    requireThat(Array.isArray(scores) && scores.length >= 1 && scores.length <= 20, 'Invalid review scores array.');
    const normalized = scores.map(n => {
      const val = Number(n);
      requireThat(Number.isFinite(val) && val >= 0 && val <= 100, 'Each question score must be between 0 and 100.');
      return Math.round(val * 10) / 10;
    });
    const now = Date.now();
    await db.transaction(async () => {
      await db.run(
        `INSERT INTO paper_reviews (paper_id, student_id, scores, updated_at) VALUES (?, ?, ?, ?)
         ON CONFLICT(paper_id, student_id) DO UPDATE SET scores = excluded.scores, updated_at = excluded.updated_at`,
        paperId,
        user.id,
        JSON.stringify(normalized),
        now
      );
    });
    return { paperId, scores: normalized, updatedAt: now };
  }

  return {
    listPapers,
    uploadPaper,
    updatePaper,
    deletePaper,
    downloadPaper,
    getReview,
    saveReview
  };
}
