import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from './app.mjs';
import { convertPlaceholders } from './db-adapter.mjs';

const ORIGIN = 'http://127.0.0.1:5173';

test('static serving serves SPA, assets, and blocks path traversal for Render deployment', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'scholarly-static-'));
  await mkdir(join(dir, 'assets'), { recursive: true });
  await writeFile(join(dir, 'index.html'), '<!doctype html><html><body>Scholarly SPA</body></html>');
  await writeFile(join(dir, 'assets', 'app.js'), 'console.log("ok");');
  t.after(async () => rm(dir, { recursive: true, force: true }));

  const app = createApp({ allowDemo: true, staticDir: dir });
  await app.ready;
  await new Promise(resolve => app.server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${app.server.address().port}`;
  t.after(() => app.close());

  const root = await fetch(`${baseUrl}/`);
  assert.equal(root.status, 200);
  assert.match(await root.text(), /Scholarly SPA/);

  const spa = await fetch(`${baseUrl}/Student/Dashboard`);
  assert.equal(spa.status, 200);
  assert.match(await spa.text(), /Scholarly SPA/);

  const js = await fetch(`${baseUrl}/assets/app.js`);
  assert.equal(js.status, 200);
  assert.match(js.headers.get('cache-control') ?? '', /immutable/);

  const missingAsset = await fetch(`${baseUrl}/assets/missing.js`);
  assert.equal(missingAsset.status, 404);

  const traversal = await fetch(`${baseUrl}/..%2Fpackage.json`);
  assert.equal(traversal.status, 404);
});

test('demo-status and HttpOnly demo cookie flow work for browser evaluators and clear on sign-out', async t => {
  const app = createApp({ allowDemo: true });
  await app.ready;
  await new Promise(resolve => app.server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${app.server.address().port}`;
  t.after(() => app.close());

  const statusRes = await fetch(`${baseUrl}/api/auth/demo-status`);
  assert.equal(statusRes.status, 200);
  assert.equal((await statusRes.json()).demoEnabled, true);

  const loginRes = await fetch(`${baseUrl}/api/demo/session`, {
    method: 'POST',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ role: 'Teacher' })
  });
  assert.equal(loginRes.status, 201);
  const cookie = loginRes.headers.getSetCookie().map(c => c.split(';')[0]).join('; ');
  assert.match(cookie, /scholarly_demo=/);

  const wsRes = await fetch(`${baseUrl}/api/workspace`, { headers: { Cookie: cookie } });
  assert.equal(wsRes.status, 200);
  assert.equal((await wsRes.json()).user.role, 'Teacher');

  const delRes = await fetch(`${baseUrl}/api/demo/session`, {
    method: 'DELETE',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Cookie: cookie }
  });
  assert.equal(delRes.status, 200);

  const afterLogout = await fetch(`${baseUrl}/api/workspace`, { headers: { Cookie: cookie } });
  assert.equal(afterLogout.status, 401);
});

test('SQLite papers lifecycle enforces PDF validation, teacher release locking, and student review persistence', async t => {
  const app = createApp({ allowDemo: true });
  await app.ready;
  await new Promise(resolve => app.server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${app.server.address().port}`;
  t.after(() => app.close());

  const getToken = async role => {
    const res = await fetch(`${baseUrl}/api/demo/session`, {
      method: 'POST',
      headers: { Origin: ORIGIN, 'Content-Type': 'application/json' },
      body: JSON.stringify({ role })
    });
    return (await res.json()).token;
  };

  const teacherToken = await getToken('Teacher');
  const studentToken = await getToken('Student');

  // Seeded locked paper (ds3) cannot be downloaded by student until teacher releases it
  const lockedDl = await fetch(`${baseUrl}/api/papers/ds3/download`, {
    headers: { Authorization: `Bearer ${studentToken}` }
  });
  assert.equal(lockedDl.status, 403);

  // Invalid non-PDF rejected on upload
  const badUpload = await fetch(`${baseUrl}/api/papers`, {
    method: 'POST',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Authorization: `Bearer ${teacherToken}` },
    body: JSON.stringify({
      title: 'Fake PDF',
      subject: 'Data Structures',
      className: 'CS 2A',
      year: '2026',
      type: 'Recent test',
      completed: true,
      released: false,
      fileName: 'fake.pdf',
      contentBase64: Buffer.from('not a pdf').toString('base64')
    })
  });
  assert.equal(badUpload.status, 400);

  // Valid PDF upload starts locked, then teacher releases, then student downloads
  const validPdf = Buffer.from('%PDF-1.4\n1 0 obj <<>> endobj\n%%EOF', 'ascii').toString('base64');
  const upRes = await fetch(`${baseUrl}/api/papers`, {
    method: 'POST',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Authorization: `Bearer ${teacherToken}` },
    body: JSON.stringify({
      title: 'Midterm Practical',
      subject: 'Data Structures',
      className: 'CS 2A',
      year: '2026',
      type: 'Recent test',
      completed: true,
      released: false,
      fileName: 'midterm.pdf',
      contentBase64: validPdf
    })
  });
  assert.equal(upRes.status, 201);
  const created = await upRes.json();

  const lockedNew = await fetch(`${baseUrl}/api/papers/${created.id}/download`, {
    headers: { Authorization: `Bearer ${studentToken}` }
  });
  assert.equal(lockedNew.status, 403);

  const relRes = await fetch(`${baseUrl}/api/papers/${created.id}`, {
    method: 'PATCH',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Authorization: `Bearer ${teacherToken}` },
    body: JSON.stringify({ released: true })
  });
  assert.equal(relRes.status, 200);
  assert.equal((await relRes.json()).released, true);

  const okDl = await fetch(`${baseUrl}/api/papers/${created.id}/download`, {
    headers: { Authorization: `Bearer ${studentToken}` }
  });
  assert.equal(okDl.status, 200);
  assert.match(await okDl.text(), /^%PDF-1\.4/);

  // Student review persists in SQLite
  const saveRev = await fetch(`${baseUrl}/api/papers/ds2/review`, {
    method: 'PUT',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
    body: JSON.stringify({ scores: [8, 7, 5, 3, 6, 6] })
  });
  assert.equal(saveRev.status, 200);
  const getRev = await fetch(`${baseUrl}/api/papers/ds2/review`, {
    headers: { Authorization: `Bearer ${studentToken}` }
  });
  assert.deepEqual((await getRev.json()).scores, [8, 7, 5, 3, 6, 6]);
});

test('adaptive micro-quiz generates drills, records mastery, and feeds weak topics into AI planner', async t => {
  const app = createApp({ allowDemo: true, plannerOptions: { env: {} } });
  await app.ready;
  await new Promise(resolve => app.server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${app.server.address().port}`;
  t.after(() => app.close());

  const sessRes = await fetch(`${baseUrl}/api/demo/session`, {
    method: 'POST',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ role: 'Student' })
  });
  const token = (await sessRes.json()).token;

  const genQuiz = await fetch(`${baseUrl}/api/quiz/generate`, {
    method: 'POST',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ subject: 'Data Structures', topic: 'Graph algorithms' })
  });
  assert.equal(genQuiz.status, 200);
  const quiz = await genQuiz.json();
  assert.equal(quiz.questions.length, 4);
  assert.equal(quiz.questions[0].topic, 'Graph algorithms');

  // Record weak score (1 / 4 = 25%) -> planner should generate a concept drill block
  const attemptRes = await fetch(`${baseUrl}/api/quiz/attempt`, {
    method: 'POST',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ subject: 'Data Structures', topic: 'Graph algorithms', score: 1, total: 4 })
  });
  assert.equal(attemptRes.status, 201);
  const attemptData = await attemptRes.json();
  assert.equal(attemptData.mastery.bySubject['Data Structures'].masteryPercent, 25);

  const planRes = await fetch(`${baseUrl}/api/planner/generate`, {
    method: 'POST',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ instruction: '', referenceDate: '2026-02-16' })
  });
  assert.equal(planRes.status, 200);
  const plan = await planRes.json();
  assert.ok(plan.blocks.some(b => b.title.includes('Concept drill: Graph algorithms')));
});

test('PostgreSQL adapter converts ? placeholders cleanly without touching quoted literals', () => {
  assert.equal(
    convertPlaceholders("SELECT * FROM users WHERE id=? AND note='Why?' AND role=?"),
    "SELECT * FROM users WHERE id=$1 AND note='Why?' AND role=$2"
  );
  assert.equal(
    convertPlaceholders("SELECT 'it''s ok?' AS q FROM meta WHERE key=?"),
    "SELECT 'it''s ok?' AS q FROM meta WHERE key=$1"
  );
});

test('teacher common deadlines preserve new className & custom subjects, and student roll numbers are editable cleanly', async t => {
  const app = createApp({ allowDemo: true });
  await app.ready;
  await new Promise(resolve => app.server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${app.server.address().port}`;
  t.after(() => app.close());

  // Public student signup with custom roll number (or generated clean STU-XXXX)
  const signupRes = await fetch(`${baseUrl}/api/auth/sign-up/email`, {
    method: 'POST',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Riya Verma',
      email: 'riya@example.test',
      password: 'VeryLongSecurePassword2026!',
      rollNo: '1RV24CS099'
    })
  });
  assert.equal(signupRes.status, 200);
  const studentCookie = signupRes.headers.getSetCookie().map(c => c.split(';')[0]).join('; ');

  const studentWs = await (await fetch(`${baseUrl}/api/workspace`, { headers: { Cookie: studentCookie } })).json();
  assert.equal(studentWs.user.rollNo, '1RV24CS099');
  assert.equal(studentWs.academics.students[0].rollNo, '1RV24CS099');

  // Teacher creates a new class CS 2B with custom subject Edge Computing
  const tSess = await fetch(`${baseUrl}/api/demo/session`, {
    method: 'POST',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ role: 'Teacher' })
  });
  const teacherToken = (await tSess.json()).token;

  const newCourseRes = await fetch(`${baseUrl}/api/courses/create`, {
    method: 'POST',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Authorization: `Bearer ${teacherToken}` },
    body: JSON.stringify({ subject: 'Edge Computing', className: 'CS 2B' })
  });
  assert.equal(newCourseRes.status, 201);
  const newCourse = await newCourseRes.json();

  // Student joins CS 2B and teacher approves
  await fetch(`${baseUrl}/api/courses/join`, {
    method: 'POST',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Cookie: studentCookie },
    body: JSON.stringify({ code: newCourse.joinCode })
  });
  await fetch(`${baseUrl}/api/courses/respond`, {
    method: 'POST',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Authorization: `Bearer ${teacherToken}` },
    body: JSON.stringify({ courseId: newCourse.id, studentId: studentWs.user.id, action: 'approve' })
  });

  // Teacher updates student's roll number via Attendance Tracker / Overview endpoint
  const rollRes = await fetch(`${baseUrl}/api/students/${encodeURIComponent(studentWs.user.id)}/roll-no`, {
    method: 'PATCH',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Authorization: `Bearer ${teacherToken}` },
    body: JSON.stringify({ rollNo: 'CS2B-01' })
  });
  assert.equal(rollRes.status, 200);
  assert.equal((await rollRes.json()).rollNo, 'CS2B-01');

  // Teacher assigns common deadline to CS 2B in Edge Computing -> className must NOT revert to CS 2A
  const tWs = await (await fetch(`${baseUrl}/api/workspace`, { headers: { Authorization: `Bearer ${teacherToken}` } })).json();
  const patchRes = await fetch(`${baseUrl}/api/workspace`, {
    method: 'PATCH',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Authorization: `Bearer ${teacherToken}` },
    body: JSON.stringify({
      revision: tWs.revision,
      changes: {
        assignments: [
          ...tWs.assignments,
          {
            id: 'edge-lab-1',
            title: 'Edge Node Benchmark',
            subject: 'Edge Computing',
            className: 'CS 2B',
            notes: 'Submit benchmark metrics.',
            date: '2026-12-10',
            time: '18:00',
            audience: 'Entire class',
            recipientIds: [],
            remind: true,
            closed: false
          }
        ]
      }
    })
  });
  assert.equal(patchRes.status, 200);
  const updatedTeacher = await patchRes.json();
  const createdAssign = updatedTeacher.assignments.find(a => a.id === 'edge-lab-1');
  assert.equal(createdAssign.className, 'CS 2B');

  // Teacher views course roster and reassigns student's class directly
  const rosterRes = await fetch(`${baseUrl}/api/courses/${encodeURIComponent(newCourse.id)}/students`, {
    headers: { Authorization: `Bearer ${teacherToken}` }
  });
  assert.equal(rosterRes.status, 200);
  const roster = await rosterRes.json();
  assert.ok(roster.some(s => s.id === studentWs.user.id && s.rollNo === 'CS2B-01'));

  const studentDenyClass = await fetch(`${baseUrl}/api/students/${encodeURIComponent(studentWs.user.id)}/class`, {
    method: 'PATCH',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Cookie: studentCookie },
    body: JSON.stringify({ className: 'CS 3A' })
  });
  assert.equal(studentDenyClass.status, 403);

  const classRes = await fetch(`${baseUrl}/api/students/${encodeURIComponent(studentWs.user.id)}/class`, {
    method: 'PATCH',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Authorization: `Bearer ${teacherToken}` },
    body: JSON.stringify({ className: 'CS 3A' })
  });
  assert.equal(classRes.status, 200);
  assert.equal((await classRes.json()).className, 'CS 3A');

  // Verify student sees both the updated roll number and the CS 2B assignment
  const studentAfter = await (await fetch(`${baseUrl}/api/workspace`, { headers: { Cookie: studentCookie } })).json();
  assert.equal(studentAfter.user.rollNo, 'CS2B-01');
  assert.ok(studentAfter.deadlines.some(d => d.id === 'edge-lab-1' && d.className === 'CS 2B'));
});


test('atomic approve-all, honest custom-subject quizzes, submissions with rubric feedback, interventions, and peer chat', async t => {
  const app = createApp({ allowDemo: true, plannerOptions: { env: {} } });
  await app.ready;
  await new Promise(resolve => app.server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${app.server.address().port}`;
  t.after(() => app.close());

  const tSess = await (
    await fetch(`${baseUrl}/api/demo/session`, {
      method: 'POST',
      headers: { Origin: ORIGIN, 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'Teacher' })
    })
  ).json();
  const teacherToken = tSess.token;

  const sSess = await (
    await fetch(`${baseUrl}/api/demo/session`, {
      method: 'POST',
      headers: { Origin: ORIGIN, 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'Student', studentId: 'CS2401' })
    })
  ).json();
  const studentToken = sSess.token;

  // 1. Custom subject without materials or AI key returns honest available:false (not Data Structures!)
  const quizEmpty = await (
    await fetch(`${baseUrl}/api/quiz/generate`, {
      method: 'POST',
      headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({ subject: 'Quantum Photonics', topic: 'Waveguides' })
    })
  ).json();
  assert.equal(quizEmpty.available, false);
  assert.equal(quizEmpty.questions.length, 0);

  // 2. Atomic approve-all on newly created course
  const cRes = await (
    await fetch(`${baseUrl}/api/courses/create`, {
      method: 'POST',
      headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Authorization: `Bearer ${teacherToken}` },
      body: JSON.stringify({ subject: 'Quantum Photonics', className: 'CS 2B' })
    })
  ).json();
  await fetch(`${baseUrl}/api/courses/join`, {
    method: 'POST',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
    body: JSON.stringify({ code: cRes.joinCode })
  });
  const approveAll = await (
    await fetch(`${baseUrl}/api/courses/respond-all`, {
      method: 'POST',
      headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Authorization: `Bearer ${teacherToken}` },
      body: JSON.stringify({})
    })
  ).json();
  assert.equal(approveAll.ok, true);
  assert.equal(approveAll.approvedCount, 1);

  // 3. Student submits assignment -> Teacher grades with rubric -> real count & notification emitted
  const subRes = await fetch(`${baseUrl}/api/submissions`, {
    method: 'POST',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
    body: JSON.stringify({ assignmentId: '1', notes: 'Completed 3NF decomposition.' })
  });
  assert.equal(subRes.status, 201);

  const tWs = await (await fetch(`${baseUrl}/api/workspace`, { headers: { Authorization: `Bearer ${teacherToken}` } })).json();
  const assign1 = tWs.assignments.find(a => a.id === '1');
  assert.equal(assign1.submitted, 1);

  const gradeRes = await fetch(`${baseUrl}/api/submissions/1/CS2401/grade`, {
    method: 'PATCH',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Authorization: `Bearer ${teacherToken}` },
    body: JSON.stringify({
      score: 92,
      maxScore: 100,
      rubric: [{ criterion: '3NF Accuracy', score: 92, max: 100 }],
      feedback: 'Clear functional dependency diagram.'
    })
  });
  assert.equal(gradeRes.status, 200);

  const sNotifs = await (await fetch(`${baseUrl}/api/notifications`, { headers: { Authorization: `Bearer ${studentToken}` } })).json();
  assert.ok(sNotifs.some(n => n.kind === 'feedback' && n.title.includes('Graded')));

  // 4. Configurable academic rules & teacher interventions
  const cfgRes = await (
    await fetch(`${baseUrl}/api/academics/config`, {
      method: 'PUT',
      headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Authorization: `Bearer ${teacherToken}` },
      body: JSON.stringify({ attendanceThreshold: 80, maxScore: 50, creditsPerSubject: 4 })
    })
  ).json();
  assert.equal(cfgRes.attendanceThreshold, 80);

  const intRes = await (
    await fetch(`${baseUrl}/api/interventions`, {
      method: 'POST',
      headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Authorization: `Bearer ${teacherToken}` },
      body: JSON.stringify({ studentId: 'CS2401', subject: 'Database Systems', note: 'Weekly check-in', followUpDate: '2026-12-20' })
    })
  ).json();
  assert.equal(intRes.status, 'open');

  // 5. Invite-code Peer Chat (Common + Class channels, custom private room + join by code + pin + reactions)
  const channels = await (await fetch(`${baseUrl}/api/chat/channels`, { headers: { Authorization: `Bearer ${studentToken}` } })).json();
  assert.ok(channels.some(c => c.scope === 'common'));
  assert.ok(channels.some(c => c.scope === 'class' && c.scopeValue === 'CS 2B'));

  const common = channels.find(c => c.scope === 'common');
  const postMsg = await fetch(`${baseUrl}/api/chat/messages`, {
    method: 'POST',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
    body: JSON.stringify({ channelId: common.id, body: 'Hello from common peer lounge!' })
  });
  assert.equal(postMsg.status, 201);
  const posted = await postMsg.json();

  // Reaction + pin
  const rxRes = await fetch(`${baseUrl}/api/chat/reactions`, {
    method: 'POST',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
    body: JSON.stringify({ messageId: posted.id, emoji: '👍' })
  });
  assert.equal(rxRes.status, 200);
  const pinRes = await fetch(`${baseUrl}/api/chat/pin`, {
    method: 'POST',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
    body: JSON.stringify({ channelId: common.id, messageId: posted.id })
  });
  assert.equal(pinRes.status, 200);

  const msgs = await (
    await fetch(`${baseUrl}/api/chat/messages?channelId=${encodeURIComponent(common.id)}`, {
      headers: { Authorization: `Bearer ${studentToken}` }
    })
  ).json();
  assert.ok(msgs.some(m => m.body === 'Hello from common peer lounge!' && m.reactions.some(r => r.emoji === '👍' && r.count === 1)));

  // Custom private room with invite code
  const roomRes = await fetch(`${baseUrl}/api/chat/channels`, {
    method: 'POST',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
    body: JSON.stringify({ scope: 'group', name: 'DSA Finals Prep', isPrivate: true })
  });
  assert.equal(roomRes.status, 201);
  const room = await roomRes.json();
  assert.ok(room.inviteCode && room.isPrivate);

  // Another student cannot read private room until joining via invite code
  const s2Sess = await (
    await fetch(`${baseUrl}/api/demo/session`, {
      method: 'POST',
      headers: { Origin: ORIGIN, 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'Student', studentId: 'CS2402' })
    })
  ).json();
  const s2Denied = await fetch(`${baseUrl}/api/chat/messages?channelId=${encodeURIComponent(room.id)}`, {
    headers: { Authorization: `Bearer ${s2Sess.token}` }
  });
  assert.equal(s2Denied.status, 403);

  const s2Join = await fetch(`${baseUrl}/api/chat/join`, {
    method: 'POST',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Authorization: `Bearer ${s2Sess.token}` },
    body: JSON.stringify({ code: room.inviteCode })
  });
  assert.equal(s2Join.status, 200);
  const s2Allowed = await fetch(`${baseUrl}/api/chat/messages?channelId=${encodeURIComponent(room.id)}`, {
    headers: { Authorization: `Bearer ${s2Sess.token}` }
  });
  assert.equal(s2Allowed.status, 200);
});

test('custom assessments with custom maxScore and custom/cancelled attendance sessions', async t => {
  const app = createApp({ allowDemo: true, plannerOptions: { env: {} } });
  await app.ready;
  await new Promise(resolve => app.server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${app.server.address().port}`;
  t.after(() => app.close());

  const tSess = await (
    await fetch(`${baseUrl}/api/demo/session`, {
      method: 'POST',
      headers: { Origin: ORIGIN, 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'Teacher' })
    })
  ).json();
  const teacherToken = tSess.token;

  const sSess = await (
    await fetch(`${baseUrl}/api/demo/session`, {
      method: 'POST',
      headers: { Origin: ORIGIN, 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'Student', studentId: 'CS2401' })
    })
  ).json();
  const studentToken = sSess.token;

  const tWs = await (await fetch(`${baseUrl}/api/workspace`, { headers: { Authorization: `Bearer ${teacherToken}` } })).json();
  const studentWsBefore = await (await fetch(`${baseUrl}/api/workspace`, { headers: { Authorization: `Bearer ${studentToken}` } })).json();
  const dsBefore = studentWsBefore.academics.students[0].subjects.find(s => s.subject === 'Data Structures');

  // 1. Create a custom Quiz 1 with maxScore = 20 and score 18 for CS2401
  const rosterScores = Object.fromEntries(tWs.academics.students.map(s => [s.id, s.id === 'CS2401' ? 18 : null]));
  const badQuizRes = await fetch(`${baseUrl}/api/workspace`, {
    method: 'PATCH',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Authorization: `Bearer ${teacherToken}` },
    body: JSON.stringify({
      revision: tWs.revision,
      changes: {
        assessments: [
          ...tWs.assessments,
          {
            id: 'marks-ds-quiz-1',
            subject: 'Data Structures',
            className: 'CS2A',
            kind: 'Quiz 1',
            maxScore: 20,
            published: true,
            scores: { ...rosterScores, CS2401: 25 }
          }
        ]
      }
    })
  });
  assert.equal(badQuizRes.status, 400);

  const goodQuizRes = await fetch(`${baseUrl}/api/workspace`, {
    method: 'PATCH',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Authorization: `Bearer ${teacherToken}` },
    body: JSON.stringify({
      revision: tWs.revision,
      changes: {
        assessments: [
          ...tWs.assessments,
          {
            id: 'marks-ds-quiz-1',
            subject: 'Data Structures',
            className: 'CS2A',
            kind: 'Quiz 1',
            maxScore: 20,
            published: true,
            scores: rosterScores
          }
        ]
      }
    })
  });
  assert.equal(goodQuizRes.status, 200);
  const tWsAfterQuiz = await goodQuizRes.json();

  // 2. Add an extra class session (held) AND a cancelled session
  const extraRecords = Object.fromEntries(tWsAfterQuiz.academics.students.map(s => [s.id, true]));
  const attRes = await fetch(`${baseUrl}/api/workspace`, {
    method: 'PATCH',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Authorization: `Bearer ${teacherToken}` },
    body: JSON.stringify({
      revision: tWsAfterQuiz.revision,
      changes: {
        attendanceSessions: [
          ...tWsAfterQuiz.attendanceSessions,
          {
            id: 'attendance-data-structures-2026-04-10-extra',
            subject: 'Data Structures',
            className: 'CS2A',
            date: '2026-04-10',
            slot: '16:00–17:00 · Extra Class',
            status: 'held',
            sessionType: 'extra',
            records: extraRecords
          },
          {
            id: 'attendance-0-2026-04-11-0',
            subject: 'Data Structures',
            className: 'CS2A',
            date: '2026-04-11',
            slot: '09:00–10:00 · Lecture',
            status: 'cancelled',
            sessionType: 'regular',
            records: {}
          }
        ]
      }
    })
  });
  assert.equal(attRes.status, 200);

  const studentWsAfter = await (await fetch(`${baseUrl}/api/workspace`, { headers: { Authorization: `Bearer ${studentToken}` } })).json();
  const dsAfter = studentWsAfter.academics.students[0].subjects.find(s => s.subject === 'Data Structures');
  assert.equal(dsAfter.total, dsBefore.total + 18);
  assert.equal(dsAfter.maximum, dsBefore.maximum + 20);
  assert.ok(dsAfter.assessments.some(a => a.kind === 'Quiz 1' && a.score === 18 && a.maxScore === 20));
  // Only the held extra class increments held & attended; cancelled class is excluded
  assert.equal(dsAfter.held, dsBefore.held + 1);
  assert.equal(dsAfter.attended, dsBefore.attended + 1);
});

test('multi-institute isolation: create institute, faculty invite code, domain auto-match, and cross-institute isolation', async t => {
  const app = createApp({ allowDemo: true, plannerOptions: { env: {} } });
  await app.ready;
  await new Promise(resolve => app.server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${app.server.address().port}`;
  t.after(() => app.close());

  // 1. Default teacher creates RVCE institute
  const tDemo = await (
    await fetch(`${baseUrl}/api/demo/session`, {
      method: 'POST',
      headers: { Origin: ORIGIN, 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'Teacher' })
    })
  ).json();

  const createInstRes = await fetch(`${baseUrl}/api/institutes`, {
    method: 'POST',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Authorization: `Bearer ${tDemo.token}` },
    body: JSON.stringify({
      name: 'RV College of Engineering',
      code: 'RVCE',
      emailDomain: 'rvce.edu.in',
      becomeTeacher: true
    })
  });
  assert.equal(createInstRes.status, 201);
  const rvce = await createInstRes.json();
  assert.equal(rvce.code, 'RVCE');
  assert.ok(rvce.teacherJoinCode.startsWith('RVCE-FAC-'));

  // 2. Second faculty member signs up using RVCE faculty invite code -> becomes Teacher in RVCE
  const facSignup = await fetch(`${baseUrl}/api/auth/sign-up/email`, {
    method: 'POST',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Prof. Ananya Rao',
      email: 'ananya@rvce.edu.in',
      password: 'VeryLongSecurePassword2026!',
      instituteCode: rvce.teacherJoinCode
    })
  });
  assert.equal(facSignup.status, 200);
  const facCookie = facSignup.headers.getSetCookie().map(c => c.split(';')[0]).join('; ');
  const facWs = await (await fetch(`${baseUrl}/api/workspace`, { headers: { Cookie: facCookie } })).json();
  assert.equal(facWs.user.role, 'Teacher');
  assert.equal(facWs.institute.code, 'RVCE');

  // RVCE teacher creates a course
  const rvceCourseRes = await fetch(`${baseUrl}/api/courses/create`, {
    method: 'POST',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Cookie: facCookie },
    body: JSON.stringify({ subject: 'AI Systems', className: 'CS 3A' })
  });
  assert.equal(rvceCourseRes.status, 201);
  const rvceCourse = await rvceCourseRes.json();

  // 3. Student signs up with @rvce.edu.in email (no code) -> auto-matched to RVCE
  const stuSignup = await fetch(`${baseUrl}/api/auth/sign-up/email`, {
    method: 'POST',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Rohan Kulkarni',
      email: 'rohan@rvce.edu.in',
      password: 'VeryLongSecurePassword2026!'
    })
  });
  assert.equal(stuSignup.status, 200);
  const stuCookie = stuSignup.headers.getSetCookie().map(c => c.split(';')[0]).join('; ');
  const stuWs = await (await fetch(`${baseUrl}/api/workspace`, { headers: { Cookie: stuCookie } })).json();
  assert.equal(stuWs.user.role, 'Student');
  assert.equal(stuWs.institute.code, 'RVCE');

  // RVCE student can join RVCE course
  const joinOk = await fetch(`${baseUrl}/api/courses/join`, {
    method: 'POST',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Cookie: stuCookie },
    body: JSON.stringify({ code: rvceCourse.joinCode })
  });
  assert.equal(joinOk.status, 200);

  // 4. Default institute student CANNOT create an institute (403), CANNOT join RVCE course (403), and cannot see RVCE chat
  const defStu = await (
    await fetch(`${baseUrl}/api/demo/session`, {
      method: 'POST',
      headers: { Origin: ORIGIN, 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'Student', studentId: 'CS2401' })
    })
  ).json();
  const stuCreateInst = await fetch(`${baseUrl}/api/institutes`, {
    method: 'POST',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Authorization: `Bearer ${defStu.token}` },
    body: JSON.stringify({ name: 'Fake College', code: 'FAKE' })
  });
  assert.equal(stuCreateInst.status, 403);
  const crossJoin = await fetch(`${baseUrl}/api/courses/join`, {
    method: 'POST',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Authorization: `Bearer ${defStu.token}` },
    body: JSON.stringify({ code: rvceCourse.joinCode })
  });
  assert.equal(crossJoin.status, 403);

  const rvceChats = await (await fetch(`${baseUrl}/api/chat/channels`, { headers: { Cookie: stuCookie } })).json();
  assert.ok(rvceChats.some(c => c.scope === 'common' && c.scopeValue === 'RV College of Engineering'));
  assert.ok(!rvceChats.some(c => c.id === 'chan-common'));
});
