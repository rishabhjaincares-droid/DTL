import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from './app.mjs';

const origin = 'http://127.0.0.1:5173';

async function fixture(t) {
  const app = createApp({ allowDemo: true });
  await new Promise(resolve => app.server.listen(0, '127.0.0.1', resolve));
  const url = 'http://127.0.0.1:' + app.server.address().port;
  let closed = false;
  const close = async () => { if (!closed) { closed = true; await app.close(); } };
  t.after(close);

  async function call(path, { token, body, method = body === undefined ? 'GET' : 'POST' } = {}) {
    const res = await fetch(url + path, {
      method,
      headers: {
        Origin: origin,
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {})
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {})
    });
    return { status: res.status, data: await res.json() };
  }

  const session = async (role = 'Student', studentId = 'CS2401') => {
    const r = await call('/api/demo/session', { body: { role, studentId } });
    assert.equal(r.status, 201);
    return r.data.token;
  };

  return { app, url, call, session };
}

test('Teacher views courses, join codes, and student enrollment lifecycle', async (t) => {
  const f = await fixture(t);
  const teacher = await f.session('Teacher');
  const student = await f.session('Student', 'CS2402');

  // 1. Teacher gets their courses
  const teacherCourses = await f.call('/api/courses', { token: teacher });
  assert.equal(teacherCourses.status, 200);
  assert(teacherCourses.data.length >= 2);
  const dbmsCourse = teacherCourses.data.find(c => c.subject === 'Database Systems');
  assert(dbmsCourse);
  assert(dbmsCourse.joinCode);
  assert.equal(dbmsCourse.isOpen, true);

  // 2. Student joins a new un-enrolled course (or re-requests)
  // Let's create a fresh student
  f.app.store.db.prepare("INSERT INTO users(id, role, name, class_id, roll_no) VALUES('student-fresh','Student','Fresh Student','unassigned-fresh','CS2499')").run();
  const tokenFresh = f.app.store.db.prepare("INSERT INTO sessions VALUES('fresh-token','student-fresh',?)").run(Date.now() + 86400000);
  const freshToken = '0000000000000000000000000000000000000000000000000000000000000001';
  // Use direct hash
  const { createHash } = await import('node:crypto');
  const h = createHash('sha256').update(freshToken).digest('hex');
  f.app.store.db.prepare("INSERT INTO sessions VALUES(?,'student-fresh',?)").run(h, Date.now() + 86400000);

  // Student requests join using joinCode
  const joinRes = await f.call('/api/courses/join', {
    token: freshToken,
    body: { code: dbmsCourse.joinCode }
  });
  assert.equal(joinRes.status, 200);
  assert.equal(joinRes.data.status, 'pending');

  // 3. Teacher sees pending request
  const pendingRes = await f.call('/api/courses/pending', { token: teacher });
  assert.equal(pendingRes.status, 200);
  const request = pendingRes.data.find(r => r.studentId === 'student-fresh');
  assert(request);
  assert.equal(request.studentName, 'Fresh Student');

  // 4. Teacher approves the request
  const approveRes = await f.call('/api/courses/respond', {
    token: teacher,
    body: { courseId: dbmsCourse.id, studentId: 'student-fresh', action: 'approve' }
  });
  assert.equal(approveRes.status, 200);
  assert.equal(approveRes.data.status, 'approved');

  // 5. Check student courses list now shows approved
  const studentCourses = await f.call('/api/courses', { token: freshToken });
  assert.equal(studentCourses.status, 200);
  const enrolled = studentCourses.data.find(c => c.courseId === dbmsCourse.id);
  assert.equal(enrolled.status, 'approved');

  // 6. Teacher regenerates join code
  const regenRes = await f.call('/api/courses/regenerate-code', {
    token: teacher,
    body: { courseId: dbmsCourse.id }
  });
  assert.equal(regenRes.status, 200);
  assert.notEqual(regenRes.data.joinCode, dbmsCourse.joinCode);

  // 7. Teacher locks course
  const toggleRes = await f.call('/api/courses/toggle-open', {
    token: teacher,
    body: { courseId: dbmsCourse.id, isOpen: false }
  });
  assert.equal(toggleRes.status, 200);
  assert.equal(toggleRes.data.isOpen, false);

  // 8. Attempt to join closed course is rejected
  const closedJoin = await f.call('/api/courses/join', {
    token: freshToken,
    body: { code: regenRes.data.joinCode }
  });
  assert.equal(closedJoin.status, 400);

  // 9. Teacher creates a new class/course
  const createRes = await f.call('/api/courses/create', {
    token: teacher,
    body: { subject: 'Cloud Computing', className: 'CS 2B' }
  });
  assert.equal(createRes.status, 201);
  assert.equal(createRes.data.subject, 'Cloud Computing');
  assert.equal(createRes.data.className, 'CS 2B');
  assert(createRes.data.joinCode);

  // 10. Study materials: teacher uploads for CS 2A (student approved) and CS 2B (student not enrolled)
  const sampleText = 'Week 1 Notes: Normalization';
  const mat2a = await f.call('/api/materials', {
    token: teacher,
    body: {
      title: 'Normalization Notes',
      subject: 'Database Systems',
      className: 'CS 2A',
      description: '1NF to BCNF summary',
      fileName: 'normalization.txt',
      mimeType: 'text/plain',
      contentBase64: Buffer.from(sampleText, 'utf8').toString('base64')
    }
  });
  assert.equal(mat2a.status, 201);
  assert.equal(mat2a.data.className, 'CS 2A');

  const mat2b = await f.call('/api/materials', {
    token: teacher,
    body: {
      title: 'Cloud Intro',
      subject: 'Cloud Computing',
      className: 'CS 2B',
      fileName: 'cloud.txt',
      mimeType: 'text/plain',
      contentBase64: Buffer.from('Cloud basics', 'utf8').toString('base64')
    }
  });
  assert.equal(mat2b.status, 201);

  const studentMats = await f.call('/api/materials', { token: freshToken });
  assert.equal(studentMats.status, 200);
  assert(studentMats.data.some(m => m.id === mat2a.data.id));
  assert(!studentMats.data.some(m => m.id === mat2b.data.id));

  const dlRes = await fetch(`${f.url}/api/materials/${mat2a.data.id}/download`, {
    headers: { Authorization: `Bearer ${freshToken}` }
  });
  assert.equal(dlRes.status, 200);
  assert.equal(await dlRes.text(), sampleText);

  const blockedDl = await fetch(`${f.url}/api/materials/${mat2b.data.id}/download`, {
    headers: { Authorization: `Bearer ${freshToken}` }
  });
  assert.equal(blockedDl.status, 403);

  const delRes = await fetch(`${f.url}/api/materials/${mat2a.data.id}`, {
    method: 'DELETE',
    headers: {
      Origin: 'http://127.0.0.1:5173',
      'Content-Type': 'application/json',
      Authorization: `Bearer ${teacher}`
    }
  });
  assert.equal(delRes.status, 200);
});
