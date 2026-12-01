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

  // Verify student sees both the updated roll number and the CS 2B assignment
  const studentAfter = await (await fetch(`${baseUrl}/api/workspace`, { headers: { Cookie: studentCookie } })).json();
  assert.equal(studentAfter.user.rollNo, 'CS2B-01');
  assert.ok(studentAfter.deadlines.some(d => d.id === 'edge-lab-1' && d.className === 'CS 2B'));
});
