import { attendance, marks, students as seedStudents, subjects, codes } from '../src/data.ts';
import { assessmentKinds, attendanceSlots, attendanceSessionId, gradeFor, pointsFor } from '../src/academic-data.ts';
import { dateTime, list, requireThat } from './validation.mjs';

export async function createAcademics(db) {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS teaching_subjects(teacher_id TEXT REFERENCES users(id), subject TEXT NOT NULL, PRIMARY KEY(teacher_id, subject));
    CREATE TABLE IF NOT EXISTS academic_baselines(student_id TEXT REFERENCES users(id), subject TEXT NOT NULL, attended INTEGER NOT NULL CHECK(attended>=0), held INTEGER NOT NULL CHECK(held>=attended), PRIMARY KEY(student_id, subject));
    CREATE TABLE IF NOT EXISTS assessments(id TEXT PRIMARY KEY, class_id TEXT NOT NULL, subject TEXT NOT NULL, kind TEXT NOT NULL, published INTEGER NOT NULL CHECK(published IN (0,1)), UNIQUE(class_id, subject, kind));
    CREATE TABLE IF NOT EXISTS assessment_scores(assessment_id TEXT REFERENCES assessments(id), student_id TEXT REFERENCES users(id), score REAL CHECK(score IS NULL OR (score>=0 AND score<=50)), PRIMARY KEY(assessment_id, student_id));
    CREATE TABLE IF NOT EXISTS attendance_sessions(id TEXT PRIMARY KEY, class_id TEXT NOT NULL, subject TEXT NOT NULL, day TEXT NOT NULL, slot TEXT NOT NULL, owner_id TEXT REFERENCES users(id), UNIQUE(class_id, subject, day, slot));
    CREATE TABLE IF NOT EXISTS attendance_entries(session_id TEXT REFERENCES attendance_sessions(id), student_id TEXT REFERENCES users(id), present INTEGER NOT NULL CHECK(present IN (0,1)), PRIMARY KEY(session_id, student_id));
    CREATE INDEX IF NOT EXISTS attendance_student_index ON attendance_entries(student_id);
  `);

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
        for (const [kindIndex, kind] of assessmentKinds.entries()) {
          const id = `marks-${subjectIndex}-${kindIndex}`;
          await db.run('INSERT INTO assessments VALUES(?,?,?,?,1) ON CONFLICT (id) DO NOTHING', id, 'CS2A', subject, kind);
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

  const members = async user =>
    (
      await db.all(
        `SELECT DISTINCT id FROM users WHERE role='Student' AND (
          class_id=? OR id IN (
            SELECT e.student_id FROM course_enrollments e
            JOIN courses c ON c.id=e.course_id
            WHERE c.teacher_id=? AND e.status='approved'
          )
        ) ORDER BY id`,
        user.class_id,
        user.id
      )
    ).map(row => row.id);

  const teachable = async user => (await db.all('SELECT subject FROM teaching_subjects WHERE teacher_id=?', user.id)).map(row => row.subject);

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
      'SELECT a.* FROM assessments a JOIN teaching_subjects t ON t.subject=a.subject WHERE t.teacher_id=? ORDER BY a.id',
      user.id
    );
    return Promise.all(
      rows.map(async row => ({
        id: row.id,
        subject: row.subject,
        className: row.class_id,
        kind: row.kind,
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
    const roster =
      user.role === 'Teacher'
        ? await db.all(
            `SELECT DISTINCT * FROM users WHERE role='Student' AND (
              class_id=? OR id IN (
                SELECT e.student_id FROM course_enrollments e
                JOIN courses c ON c.id=e.course_id
                WHERE c.teacher_id=? AND e.status='approved'
              )
            ) ORDER BY id`,
            user.class_id,
            user.id
          )
        : [user];

    const records = await Promise.all(
      roster.map(async student => {
        const rows = await Promise.all(
          subjects.map(async (subject, index) => {
            const scores = await Promise.all(
              assessmentKinds.map(async kind => {
                const row = await db.get(
                  'SELECT s.score FROM assessment_scores s JOIN assessments a ON a.id=s.assessment_id WHERE s.student_id=? AND a.class_id=? AND a.subject=? AND a.kind=? AND a.published=1',
                  student.id,
                  student.class_id,
                  subject,
                  kind
                );
                return row?.score === null || row?.score === undefined ? null : Number(row.score);
              })
            );
            const available = scores.filter(value => value !== null);
            const total = available.reduce((sum, value) => sum + value, 0);
            const maximum = available.length * 50;
            const percent = maximum ? (total / maximum) * 100 : null;
            const baseline = (await db.get('SELECT attended, held FROM academic_baselines WHERE student_id=? AND subject=?', student.id, subject)) ?? {
              attended: 0,
              held: 0
            };
            const additions = (await db.get(
              'SELECT COALESCE(SUM(e.present), 0) AS attended, COUNT(*) AS held FROM attendance_entries e JOIN attendance_sessions s ON s.id=e.session_id WHERE e.student_id=? AND s.subject=? AND s.class_id=?',
              student.id,
              subject,
              student.class_id
            )) ?? { attended: 0, held: 0 };
            const attended = Number(baseline.attended) + Number(additions.attended);
            const held = Number(baseline.held) + Number(additions.held);
            return {
              subject,
              code: codes[index],
              credits: 4,
              scores,
              total,
              maximum,
              percent,
              grade: gradeFor(percent),
              complete: available.length === 3,
              change: scores[0] !== null && scores[1] !== null ? ((scores[1] - scores[0]) / 50) * 100 : null,
              attended,
              held,
              attendancePercent: held ? (attended / held) * 100 : 0,
              recovery: Math.max(0, Math.ceil((0.75 * held - attended) / 0.25)),
              skippable: Math.max(0, Math.floor(attended / 0.75 - held))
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
            'SELECT s.day AS date, s.subject, s.slot, e.present FROM attendance_entries e JOIN attendance_sessions s ON s.id=e.session_id WHERE e.student_id=? AND s.class_id=? ORDER BY s.day DESC, s.slot DESC LIMIT 100',
            student.id,
            student.class_id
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
          sgpa: completed.length ? completed.reduce((sum, item) => sum + pointsFor(item.percent), 0) / completed.length : null,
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
      teachableSubjects: user.role === 'Teacher' ? await teachable(user) : []
    };
  }

  async function apply(user, changes) {
    const permitted = await teachable(user);
    if ('attendanceSessions' in changes) {
      const incoming = list(changes.attendanceSessions, 'attendance sessions');
      const current = await attendanceSessions(user);
      requireThat(current.every(item => incoming.some(value => value.id === item.id)), 'Existing attendance sessions cannot be removed in this API.');
      for (const item of incoming) {
        requireThat(permitted.includes(item.subject), 'You do not teach this subject.', 403);
        requireThat(attendanceSlots.includes(item.slot), 'Unknown attendance session.');
        dateTime({ date: item.date, time: '09:00' });
        requireThat(item.date >= '2026-02-16', 'Earlier sessions are included in the historical baseline.');
        requireThat(
          item.id === attendanceSessionId(subjects.indexOf(item.subject), item.date, attendanceSlots.indexOf(item.slot)),
          'Attendance ID must match its subject, date and session.'
        );
        const existing = await db.get('SELECT * FROM attendance_sessions WHERE id=?', item.id);
        requireThat(!existing || existing.owner_id === user.id, 'Attendance session belongs to another teacher.', 403);
        await assertRoster(item.records, user);
        requireThat(Object.values(item.records).every(value => typeof value === 'boolean'), 'Every student needs a Present or Absent value.');
        await db.run('INSERT INTO attendance_sessions VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING', item.id, user.class_id, item.subject, item.date, item.slot, user.id);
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
    if ('assessments' in changes) {
      const incoming = list(changes.assessments, 'assessments');
      const current = await assessments(user);
      requireThat(incoming.length === current.length && current.every(item => incoming.some(value => value.id === item.id)), 'Include all of your existing assessments.');
      for (const item of incoming) {
        const existing = current.find(value => value.id === item.id);
        requireThat(existing && existing.subject === item.subject && existing.kind === item.kind && permitted.includes(item.subject), 'You cannot change this assessment or its subject.', 403);
        requireThat(typeof item.published === 'boolean', 'Invalid publication state.');
        await assertRoster(item.scores, user);
        requireThat(
          Object.values(item.scores).every(value => value === null || (typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 50)),
          'Scores must be between 0 and 50, or blank.'
        );
        await db.run('UPDATE assessments SET published=? WHERE id=?', Number(item.published), item.id);
        for (const [student, score] of Object.entries(item.scores)) {
          await db.run('UPDATE assessment_scores SET score=? WHERE assessment_id=? AND student_id=?', score, item.id, student);
        }
      }
    }
  }

  return { project, attendanceSessions, assessments, apply };
}
