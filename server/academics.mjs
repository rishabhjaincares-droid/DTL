import { attendance, marks, students as seedStudents, subjects, codes } from '../src/data.ts';
import { assessmentKinds as defaultKinds, attendanceSlots, attendanceSessionId, gradeFor, pointsFor } from '../src/academic-data.ts';
import { dateTime, list, requireThat } from './validation.mjs';

const DEFAULT_CONFIG = {
  maxScore: 50,
  attendanceThreshold: 75,
  creditsPerSubject: 4,
  assessmentKinds: [...defaultKinds],
  gradeScale: [
    { grade: 'A+', minPercent: 90, points: 10 },
    { grade: 'A', minPercent: 80, points: 9 },
    { grade: 'B+', minPercent: 70, points: 8 },
    { grade: 'B', minPercent: 60, points: 7 },
    { grade: 'C', minPercent: 50, points: 6 },
    { grade: 'F', minPercent: 0, points: 0 }
  ]
};

function computeGrade(percent, scale) {
  if (percent === null || percent === undefined) return '—';
  for (const row of scale) {
    if (percent >= row.minPercent) return row.grade;
  }
  return 'F';
}

function computePoints(percent, scale) {
  if (percent === null || percent === undefined) return 0;
  for (const row of scale) {
    if (percent >= row.minPercent) return row.points;
  }
  return 0;
}

function subjectCode(subject, index) {
  if (index >= 0 && index < codes.length) return codes[index];
  return subject
    .split(/\s+/)
    .map(w => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 4) || 'SUB';
}

export async function createAcademics(db) {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS teaching_subjects(teacher_id TEXT REFERENCES users(id), subject TEXT NOT NULL, PRIMARY KEY(teacher_id, subject));
    CREATE TABLE IF NOT EXISTS academic_baselines(student_id TEXT REFERENCES users(id), subject TEXT NOT NULL, attended INTEGER NOT NULL CHECK(attended>=0), held INTEGER NOT NULL CHECK(held>=attended), PRIMARY KEY(student_id, subject));
    CREATE TABLE IF NOT EXISTS assessments(id TEXT PRIMARY KEY, class_id TEXT NOT NULL, subject TEXT NOT NULL, kind TEXT NOT NULL, published INTEGER NOT NULL CHECK(published IN (0,1)), max_score REAL NOT NULL DEFAULT 50, UNIQUE(class_id, subject, kind));
    CREATE TABLE IF NOT EXISTS assessment_scores(assessment_id TEXT REFERENCES assessments(id), student_id TEXT REFERENCES users(id), score REAL CHECK(score IS NULL OR (score>=0 AND score<=500)), PRIMARY KEY(assessment_id, student_id));
    CREATE TABLE IF NOT EXISTS attendance_sessions(id TEXT PRIMARY KEY, class_id TEXT NOT NULL, subject TEXT NOT NULL, day TEXT NOT NULL, slot TEXT NOT NULL, owner_id TEXT REFERENCES users(id), status TEXT NOT NULL DEFAULT 'held', session_type TEXT NOT NULL DEFAULT 'regular', UNIQUE(class_id, subject, day, slot));
    CREATE TABLE IF NOT EXISTS attendance_entries(session_id TEXT REFERENCES attendance_sessions(id), student_id TEXT REFERENCES users(id), present INTEGER NOT NULL CHECK(present IN (0,1)), PRIMARY KEY(session_id, student_id));
    CREATE TABLE IF NOT EXISTS academic_config(id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS attendance_student_index ON attendance_entries(student_id);
  `);

  for (const ddl of [
    'ALTER TABLE assessments ADD COLUMN max_score REAL NOT NULL DEFAULT 50',
    "ALTER TABLE attendance_sessions ADD COLUMN status TEXT NOT NULL DEFAULT 'held'",
    "ALTER TABLE attendance_sessions ADD COLUMN session_type TEXT NOT NULL DEFAULT 'regular'"
  ]) {
    try {
      await db.exec(ddl);
    } catch {
      // Column already exists
    }
  }

  await db.run(
    'INSERT INTO academic_config VALUES(?,?) ON CONFLICT (id) DO NOTHING',
    'default',
    JSON.stringify(DEFAULT_CONFIG)
  );

  if (!(await db.get("SELECT value FROM meta WHERE key='academics_seeded'"))) {
    await db.transaction(async () => {
      for (const [owner, subject] of [
        ['MC', subjects[0]],
        ['MC', subjects[1]],
        ['DL', subjects[2]],
        ['SP', subjects[3]],
        ['JW', subjects[4]]
      ]) {
        await db.run('INSERT INTO teaching_subjects VALUES(?,?) ON CONFLICT (teacher_id, subject) DO NOTHING', owner, subject);
      }
      for (const [subjectIndex, subject] of subjects.entries()) {
        for (const [kindIndex, kind] of defaultKinds.entries()) {
          const id = `marks-${subjectIndex}-${kindIndex}`;
          await db.run('INSERT INTO assessments(id, class_id, subject, kind, published, max_score) VALUES(?,?,?,?,1,50) ON CONFLICT (id) DO NOTHING', id, 'CS2A', subject, kind);
          for (const [index, student] of seedStudents.entries()) {
            const score =
              index === 0 ? marks[subjectIndex][kindIndex] : Math.max(0, Math.min(50, Math.round(student.average / 2) + subjectIndex - kindIndex));
            await db.run('INSERT INTO assessment_scores VALUES(?,?,?) ON CONFLICT (assessment_id, student_id) DO NOTHING', id, 'CS240' + (index + 1), score);
          }
        }
        for (const [index, student] of seedStudents.entries()) {
          const held = attendance[subjectIndex][1];
          const present =
            index === 0
              ? attendance[subjectIndex][0]
              : subjectIndex === 0
                ? [36, 38, 29, 37, 28, 35, 33, 39][index]
                : Math.min(held, Math.round((held * student.attendance) / 100));
          await db.run('INSERT INTO academic_baselines VALUES(?,?,?,?) ON CONFLICT (student_id, subject) DO NOTHING', 'CS240' + (index + 1), subject, present, held);
        }
      }
      await db.run("INSERT INTO meta VALUES('academics_seeded', 1) ON CONFLICT (key) DO NOTHING");
    });
  }

  async function getConfig(instId = 'inst-default') {
    const key = instId && instId !== 'inst-default' ? instId : 'default';
    const row =
      (await db.get('SELECT data FROM academic_config WHERE id=?', key)) ??
      (await db.get("SELECT data FROM academic_config WHERE id='default'"));
    if (!row) return { ...DEFAULT_CONFIG };
    try {
      return { ...DEFAULT_CONFIG, ...JSON.parse(row.data) };
    } catch {
      return { ...DEFAULT_CONFIG };
    }
  }

  async function updateConfig(user, body) {
    requireThat(user.role === 'Teacher', 'Only teachers can update academic rules.', 403);
    const instId = user.institute_id || 'inst-default';
    const key = instId !== 'inst-default' ? instId : 'default';
    const current = await getConfig(instId);
    const maxScore = body?.maxScore !== undefined ? Number(body.maxScore) : current.maxScore;
    const attendanceThreshold = body?.attendanceThreshold !== undefined ? Number(body.attendanceThreshold) : current.attendanceThreshold;
    const creditsPerSubject = body?.creditsPerSubject !== undefined ? Number(body.creditsPerSubject) : current.creditsPerSubject;

    requireThat(Number.isFinite(maxScore) && maxScore >= 10 && maxScore <= 500, 'Max score must be between 10 and 500.');
    requireThat(Number.isFinite(attendanceThreshold) && attendanceThreshold >= 50 && attendanceThreshold <= 95, 'Attendance threshold must be between 50% and 95%.');
    requireThat(Number.isInteger(creditsPerSubject) && creditsPerSubject >= 1 && creditsPerSubject <= 10, 'Credits per subject must be between 1 and 10.');

    const next = {
      ...current,
      maxScore,
      attendanceThreshold,
      creditsPerSubject
    };
    await db.transaction(async () => {
      await db.run(
        'INSERT INTO academic_config VALUES(?,?) ON CONFLICT (id) DO UPDATE SET data = excluded.data',
        key,
        JSON.stringify(next)
      );
      await db.run("UPDATE meta SET value = value + 1 WHERE key = 'revision'");
    });
    return next;
  }

  const members = async user => {
    const instId = user.institute_id || 'inst-default';
    return (
      await db.all(
        `SELECT DISTINCT id FROM users WHERE role='Student' AND COALESCE(institute_id, 'inst-default')=? AND (
          (class_id=? AND ?='inst-default') OR id IN (
            SELECT e.student_id FROM course_enrollments e
            JOIN courses c ON c.id=e.course_id
            WHERE c.teacher_id=? AND e.status='approved'
          )
        ) ORDER BY id`,
        instId,
        user.class_id,
        instId,
        user.id
      )
    ).map(row => row.id);
  };

  const teachable = async user => {
    const fromTable = (await db.all('SELECT subject FROM teaching_subjects WHERE teacher_id=?', user.id)).map(row => row.subject);
    const fromCourses = (await db.all('SELECT DISTINCT subject FROM courses WHERE teacher_id=?', user.id)).map(row => row.subject);
    return Array.from(new Set([...fromTable, ...fromCourses]));
  };

  async function assertRoster(values, user) {
    requireThat(values && typeof values === 'object' && !Array.isArray(values), 'Expected student records.');
    const expected = await members(user);
    const incoming = Object.keys(values);
    requireThat(
      incoming.length === expected.length && incoming.every(id => expected.includes(id)),
      'Include exactly the students enrolled in this class.'
    );
  }

  async function attendanceSessions(user) {
    if (user.role !== 'Teacher') return [];
    const sessions = await db.all('SELECT * FROM attendance_sessions WHERE owner_id=? ORDER BY day, slot', user.id);
    return Promise.all(
      sessions.map(async row => ({
        id: row.id,
        subject: row.subject,
        className: row.class_id,
        date: row.day,
        slot: row.slot,
        status: row.status || 'held',
        sessionType: row.session_type || 'regular',
        records: Object.fromEntries(
          (await db.all('SELECT student_id, present FROM attendance_entries WHERE session_id=?', row.id)).map(record => [
            record.student_id,
            Boolean(record.present)
          ])
        )
      }))
    );
  }

  async function assessments(user) {
    if (user.role !== 'Teacher') return [];
    const rows = await db.all(
      `SELECT DISTINCT a.* FROM assessments a
       LEFT JOIN teaching_subjects t ON t.subject = a.subject AND t.teacher_id = ?
       LEFT JOIN courses c ON c.subject = a.subject AND c.teacher_id = ?
       WHERE t.teacher_id IS NOT NULL OR c.teacher_id IS NOT NULL
       ORDER BY a.id`,
      user.id,
      user.id
    );
    return Promise.all(
      rows.map(async row => ({
        id: row.id,
        subject: row.subject,
        className: row.class_id,
        kind: row.kind,
        maxScore: Number(row.max_score ?? 50),
        published: Boolean(row.published),
        scores: Object.fromEntries(
          (await db.all('SELECT student_id, score FROM assessment_scores WHERE assessment_id=?', row.id)).map(score => [
            score.student_id,
            score.score === null || score.score === undefined ? null : Number(score.score)
          ])
        )
      }))
    );
  }

  async function project(user) {
    const instId = user.institute_id || 'inst-default';
    const config = await getConfig(instId);
    const thresholdFrac = config.attendanceThreshold / 100;
    const kinds = config.assessmentKinds;
    const maxPerKind = config.maxScore;

    const roster =
      user.role === 'Teacher'
        ? await db.all(
          `SELECT DISTINCT * FROM users WHERE role='Student' AND COALESCE(institute_id, 'inst-default')=? AND (
              (class_id=? AND ?='inst-default') OR id IN (
                SELECT e.student_id FROM course_enrollments e
                JOIN courses c ON c.id=e.course_id
                WHERE c.teacher_id=? AND e.status='approved'
              )
            ) ORDER BY id`,
          instId,
          user.class_id,
          instId,
          user.id
        )
        : [user];

    const allCourses = await db.all(
      "SELECT DISTINCT subject, teacher_id, class_name FROM courses WHERE COALESCE(institute_id, 'inst-default')=?",
      instId
    );

    const records = await Promise.all(
      roster.map(async student => {
        const studentCourses = await db.all(
          `SELECT DISTINCT c.subject FROM course_enrollments e
           JOIN courses c ON c.id = e.course_id
           WHERE e.student_id = ? AND e.status = 'approved'`,
          student.id
        );
        const studentSubjects = Array.from(
          new Set([
            ...(student.class_id === 'CS2A' ? subjects : []),
            ...studentCourses.map(c => c.subject),
            ...(user.role === 'Teacher' ? await teachable(user) : []),
            ...allCourses.filter(c => c.class_name.replace(/\s+/g, '') === student.class_id.replace(/\s+/g, '')).map(c => c.subject)
          ])
        );
        const activeSubjects = studentSubjects.length ? studentSubjects : subjects;

        const rows = await Promise.all(
          activeSubjects.map(async subject => {
            const normStudentClass = String(student.class_id || '').replace(/\s+/g, '').toUpperCase();
            const scores = await Promise.all(
              kinds.map(async kind => {
                const row = await db.get(
                  `SELECT s.score FROM assessment_scores s
                   JOIN assessments a ON a.id = s.assessment_id
                   WHERE s.student_id = ? AND REPLACE(UPPER(a.class_id), ' ', '') = ? AND a.subject = ? AND a.kind = ? AND a.published = 1`,
                  student.id,
                  normStudentClass,
                  subject,
                  kind
                );
                return row?.score === null || row?.score === undefined ? null : Number(row.score);
              })
            );
            const allPublishedRows = await db.all(
              `SELECT a.kind, a.max_score, s.score
               FROM assessments a
               LEFT JOIN assessment_scores s ON s.assessment_id = a.id AND s.student_id = ?
               WHERE REPLACE(UPPER(a.class_id), ' ', '') = ? AND a.subject = ? AND a.published = 1
               ORDER BY a.id`,
              student.id,
              normStudentClass,
              subject
            );
            const assessmentsList = allPublishedRows.map(r => ({
              kind: r.kind,
              score: r.score === null || r.score === undefined ? null : Number(r.score),
              maxScore: Number(r.max_score ?? maxPerKind)
            }));
            const gradedAssessments = assessmentsList.filter(a => a.score !== null);
            const total = gradedAssessments.reduce((sum, a) => sum + a.score, 0);
            const maximum = gradedAssessments.reduce((sum, a) => sum + a.maxScore, 0);
            const percent = maximum ? (total / maximum) * 100 : null;
            const baseline = (await db.get('SELECT attended, held FROM academic_baselines WHERE student_id=? AND subject=?', student.id, subject)) ?? {
              attended: 0,
              held: 0
            };
            const additions = (await db.get(
              `SELECT COALESCE(SUM(e.present), 0) AS attended, COUNT(*) AS held
               FROM attendance_entries e
               JOIN attendance_sessions s ON s.id = e.session_id
               WHERE e.student_id = ? AND s.subject = ? AND COALESCE(s.status, 'held') != 'cancelled'`,
              student.id,
              subject
            )) ?? { attended: 0, held: 0 };
            const attended = Number(baseline.attended) + Number(additions.attended);
            const held = Number(baseline.held) + Number(additions.held);
            const denom = Math.max(0.01, 1 - thresholdFrac);
            return {
              subject,
              code: subjectCode(subject, subjects.indexOf(subject)),
              credits: config.creditsPerSubject,
              scores,
              assessments: assessmentsList,
              total,
              maximum,
              percent,
              grade: computeGrade(percent, config.gradeScale),
              complete: scores.filter(value => value !== null).length === kinds.length,
              change: scores[0] !== null && scores[1] !== null ? ((scores[1] - scores[0]) / maxPerKind) * 100 : null,
              attended,
              held,
              attendancePercent: held ? (attended / held) * 100 : 0,
              recovery: Math.max(0, Math.ceil((thresholdFrac * held - attended) / denom)),
              skippable: Math.max(0, Math.floor(attended / thresholdFrac - held))
            };
          })
        );

        const totalEarned = rows.reduce((sum, item) => sum + item.total, 0);
        const totalPossible = rows.reduce((sum, item) => sum + item.maximum, 0);
        const completed = rows.filter(item => item.complete);
        const attended = rows.reduce((sum, item) => sum + item.attended, 0);
        const held = rows.reduce((sum, item) => sum + item.held, 0);
        const history = (
          await db.all(
            "SELECT s.day AS date, s.subject, s.slot, e.present FROM attendance_entries e JOIN attendance_sessions s ON s.id=e.session_id WHERE e.student_id=? AND COALESCE(s.status, 'held') != 'cancelled' ORDER BY s.day DESC, s.slot DESC LIMIT 100",
            student.id
          )
        ).map(item => ({ ...item, present: Boolean(item.present) }));

        return {
          id: student.id,
          rollNo: student.roll_no || student.id,
          name: student.name,
          className: student.class_id,
          initials: student.name
            .split(' ')
            .map(value => value[0])
            .slice(0, 2)
            .join(''),
          subjects: rows,
          semesterAverage: totalPossible ? (totalEarned / totalPossible) * 100 : null,
          totalEarned,
          totalPossible,
          sgpa: completed.length
            ? completed.reduce((sum, item) => sum + computePoints(item.percent, config.gradeScale), 0) / completed.length
            : null,
          creditsEarned: completed.filter(item => item.percent >= 50).reduce((sum, item) => sum + item.credits, 0),
          passed: completed.filter(item => item.percent >= 50).length,
          attended,
          held,
          attendancePercent: held ? (attended / held) * 100 : 0,
          history
        };
      })
    );

    return {
      students: records,
      teachableSubjects: user.role === 'Teacher' ? await teachable(user) : [],
      config
    };
  }

  async function misconceptions(user) {
    requireThat(user.role === 'Teacher', 'Only teachers can view class misconceptions.', 403);
    const teacherSubjects = await teachable(user);
    const rosterIds = await members(user);
    if (!rosterIds.length) return [];

    const rows = await db.all(
      `SELECT subject, topic, score, total, student_id
       FROM quiz_attempts
       ORDER BY created_at DESC
       LIMIT 300`
    );

    const map = new Map();
    for (const r of rows) {
      if (!rosterIds.includes(r.student_id)) continue;
      if (teacherSubjects.length && !teacherSubjects.includes(r.subject)) continue;
      const key = `${r.subject}:::${r.topic}`;
      const entry = map.get(key) ?? {
        subject: r.subject,
        topic: r.topic,
        attempts: 0,
        earned: 0,
        total: 0,
        strugglingStudents: new Set()
      };
      const score = Number(r.score);
      const total = Number(r.total);
      entry.attempts += 1;
      entry.earned += score;
      entry.total += total;
      if (total > 0 && score / total < 0.75) {
        entry.strugglingStudents.add(r.student_id);
      }
      map.set(key, entry);
    }

    return Array.from(map.values())
      .map(e => ({
        subject: e.subject,
        topic: e.topic,
        attempts: e.attempts,
        avgPercent: e.total ? Math.round((e.earned / e.total) * 100) : 0,
        strugglingCount: e.strugglingStudents.size
      }))
      .sort((a, b) => a.avgPercent - b.avgPercent);
  }

  async function apply(user, changes) {
    const permitted = await teachable(user);
    const config = await getConfig(user.institute_id || 'inst-default');
    if ('attendanceSessions' in changes) {
      const incoming = list(changes.attendanceSessions, 'attendance sessions');
      const current = await attendanceSessions(user);
      requireThat(current.every(item => incoming.some(value => value.id === item.id)), 'Existing attendance sessions cannot be removed in this API.');
      for (const item of incoming) {
        requireThat(permitted.includes(item.subject), 'You do not teach this subject.', 403);
        const slotLabel = typeof item.slot === 'string' ? item.slot.trim() : '';
        requireThat(slotLabel.length >= 3 && slotLabel.length <= 80, 'Session slot must be between 3 and 80 characters.');
        const status = item.status === 'cancelled' ? 'cancelled' : 'held';
        const sessionType = ['regular', 'extra', 'preponed', 'postponed'].includes(item.sessionType)
          ? item.sessionType
          : 'regular';
        dateTime({ date: item.date, time: '09:00' });
        requireThat(item.date >= '2026-02-16', 'Earlier sessions are included in the historical baseline.');
        const subjIdx = subjects.indexOf(item.subject);
        const slotIdx = attendanceSlots.indexOf(slotLabel);
        if (subjIdx >= 0 && slotIdx >= 0) {
          requireThat(
            item.id === attendanceSessionId(subjIdx, item.date, slotIdx),
            'Attendance ID must match its subject, date and session.'
          );
        } else {
          requireThat(typeof item.id === 'string' && item.id.startsWith('attendance-') && item.id.length >= 12, 'Invalid attendance session ID.');
        }
        const existing = await db.get('SELECT * FROM attendance_sessions WHERE id=?', item.id);
        requireThat(!existing || existing.owner_id === user.id, 'Attendance session belongs to another teacher.', 403);
        const classCol = item.className ? item.className.replace(/\s+/g, '') : user.class_id;
        await db.run(
          'INSERT INTO attendance_sessions(id, class_id, subject, day, slot, owner_id, status, session_type) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET status=excluded.status, session_type=excluded.session_type',
          item.id,
          classCol,
          item.subject,
          item.date,
          slotLabel,
          user.id,
          status,
          sessionType
        );
        if (status === 'cancelled') {
          await db.run('DELETE FROM attendance_entries WHERE session_id=?', item.id);
        } else {
          await assertRoster(item.records, user);
          requireThat(Object.values(item.records).every(value => typeof value === 'boolean'), 'Every student needs a Present or Absent value.');
          for (const [student, present] of Object.entries(item.records)) {
            await db.run(
              'INSERT INTO attendance_entries VALUES(?,?,?) ON CONFLICT(session_id,student_id) DO UPDATE SET present=excluded.present',
              item.id,
              student,
              Number(present)
            );
          }
        }
      }
    }
    if ('assessments' in changes) {
      const incoming = list(changes.assessments, 'assessments');
      const current = await assessments(user);
      requireThat(current.every(item => incoming.some(value => value.id === item.id)), 'Include all of your existing assessments.');
      for (const item of incoming) {
        const existing = current.find(value => value.id === item.id);
        const itemMax = item.maxScore !== undefined ? Number(item.maxScore) : Number(existing?.maxScore ?? config.maxScore ?? 50);
        requireThat(Number.isFinite(itemMax) && itemMax >= 1 && itemMax <= 500, 'Maximum marks must be between 1 and 500.');
        if (existing) {
          requireThat(existing.subject === item.subject && existing.kind === item.kind && permitted.includes(item.subject), 'You cannot change this assessment or its subject.', 403);
        } else {
          requireThat(typeof item.id === 'string' && item.id.trim().length >= 3 && item.id.trim().length <= 120, 'Invalid assessment ID.');
          requireThat(permitted.includes(item.subject), 'You do not teach this subject.', 403);
          const kindLabel = String(item.kind || '').trim();
          requireThat(kindLabel.length >= 1 && kindLabel.length <= 60, 'Assessment name must be between 1 and 60 characters.');
        }
        requireThat(typeof item.published === 'boolean', 'Invalid publication state.');
        await assertRoster(item.scores, user);
        requireThat(
          Object.values(item.scores).every(value => value === null || (typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= itemMax)),
          `Scores must be between 0 and ${itemMax}, or blank.`
        );
        if (existing) {
          await db.run('UPDATE assessments SET published=?, max_score=? WHERE id=?', Number(item.published), itemMax, item.id);
        } else {
          const classCol = String(item.className || user.class_id || 'CS2A').replace(/\s+/g, '');
          await db.run(
            'INSERT INTO assessments(id, class_id, subject, kind, published, max_score) VALUES(?,?,?,?,?,?)',
            item.id.trim(),
            classCol,
            item.subject,
            String(item.kind).trim(),
            Number(item.published),
            itemMax
          );
        }
        for (const [student, score] of Object.entries(item.scores)) {
          await db.run(
            'INSERT INTO assessment_scores VALUES(?,?,?) ON CONFLICT(assessment_id, student_id) DO UPDATE SET score = excluded.score',
            item.id,
            student,
            score
          );
        }
      }
    }
  }

  return { project, attendanceSessions, assessments, apply, getConfig, updateConfig, misconceptions };
}
