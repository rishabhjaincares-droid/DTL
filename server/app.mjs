import { createServer } from 'node:http';
import { randomBytes, createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import { openDatabase } from './database.mjs';
import { ApiError, requireThat } from './validation.mjs';
import { createAuthentication } from './auth.mjs';

const hash = value => createHash('sha256').update(value).digest('hex');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8'
};

function parseCookie(header, name) {
  if (!header) return null;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

function clientIp(request) {
  const forwarded = request.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return request.socket.remoteAddress ?? '127.0.0.1';
}

function isSecureRequest(request) {
  return process.env.NODE_ENV === 'production' || request.headers['x-forwarded-proto'] === 'https';
}

function serveStaticFile(staticDir, pathname, response, method) {
  const root = resolve(staticDir);
  const cleanRel = decodeURIComponent(pathname).replace(/^\/+/, '');
  let target = resolve(root, cleanRel || 'index.html');
  if (target !== root && !target.startsWith(root + sep)) {
    return false;
  }

  let isAssetFile = false;
  try {
    const st = statSync(target);
    if (st.isFile()) isAssetFile = true;
  } catch {
    isAssetFile = false;
  }

  if (!isAssetFile) {
    if (extname(cleanRel)) return false;
    target = resolve(root, 'index.html');
    try {
      if (!statSync(target).isFile()) return false;
    } catch {
      return false;
    }
  }

  const ext = extname(target).toLowerCase();
  const contentType = MIME_TYPES[ext] ?? 'application/octet-stream';
  const cacheControl = target.includes(`${sep}assets${sep}`)
    ? 'public, max-age=31536000, immutable'
    : 'no-cache';

  const body = readFileSync(target);
  response.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': body.length,
    'Cache-Control': cacheControl,
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin'
  });
  response.end(method === 'HEAD' ? undefined : body);
  return true;
}

function bodyOf(request, maxBytes = 1024 * 1024) {
  return new Promise((resolvePromise, reject) => {
    let size = 0;
    const chunks = [];
    let oversized = false;
    request.on('data', chunk => {
      size += chunk.length;
      if (size > maxBytes) {
        if (!oversized) reject(new ApiError(413, 'Request body is too large.'));
        oversized = true;
        return;
      }
      if (!oversized) chunks.push(chunk);
    });
    request.on('end', () => {
      if (oversized) return;
      try {
        resolvePromise(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new ApiError(400, 'Invalid JSON body.'));
      }
    });
    request.on('error', reject);
  });
}

export function createApp({
  filename,
  databaseUrl,
  allowDemo = false,
  origins = ['http://127.0.0.1:5173', 'http://localhost:5173', 'http://127.0.0.1:4173', 'http://localhost:4173'],
  plannerOptions,
  authOptions,
  staticDir
} = {}) {
  let store;
  let auth;
  const ready = (async () => {
    store = await openDatabase(filename ?? ':memory:', { databaseUrl, plannerOptions });
    auth = await createAuthentication(store, origins, authOptions);
  })();
  const rate = new Map();

  const send = (response, status, payload) => {
    response.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'same-origin'
    });
    response.end(JSON.stringify(payload));
  };

  const server = createServer(async (request, response) => {
    try {
      await ready;
      const url = new URL(request.url, 'http://127.0.0.1');

      if (!url.pathname.startsWith('/api/')) {
        if (staticDir && (request.method === 'GET' || request.method === 'HEAD')) {
          if (serveStaticFile(staticDir, url.pathname, response, request.method)) return;
        }
        throw new ApiError(404, 'API route not found.');
      }

      if (request.method === 'GET' && url.pathname === '/api/health') {
        return send(response, 200, { ok: true, database: store.dialect, mode: 'authenticated' });
      }
      if (request.method === 'GET' && url.pathname === '/api/auth/demo-status') {
        return send(response, 200, { demoEnabled: Boolean(allowDemo) });
      }

      if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(request.method)) {
        requireThat(origins.includes(request.headers.origin), 'Request origin is not allowed.', 403);
        requireThat(request.headers['content-type']?.split(';')[0] === 'application/json', 'Use application/json.', 415);
      }

      if (url.pathname.startsWith('/api/auth/')) {
        const route = url.pathname.slice('/api/auth/'.length);
        requireThat(
          (request.method === 'POST' &&
            ['sign-up/email', 'sign-in/email', 'sign-out', 'request-password-reset', 'reset-password'].includes(route)) ||
          (request.method === 'GET' && ['get-session', 'ok'].includes(route)),
          'Auth route not found.',
          404
        );
        const headers = new Headers();
        for (const [key, value] of Object.entries(request.headers)) {
          if (value) headers.set(key, Array.isArray(value) ? value.join(',') : value);
        }
        headers.set('x-scholarly-ip', clientIp(request));
        const body = request.method === 'POST' ? JSON.stringify(await bodyOf(request)) : undefined;
        const baseForAuth = process.env.BETTER_AUTH_URL ?? process.env.RENDER_EXTERNAL_URL ?? origins[0];
        const result = await auth.handler(new Request(new URL(request.url, baseForAuth), { method: request.method, headers, body }));
        response.statusCode = result.status;
        for (const [key, value] of result.headers) {
          if (key !== 'set-cookie') response.setHeader(key, value);
        }
        const cookies = result.headers.getSetCookie();
        if (cookies.length) response.setHeader('Set-Cookie', cookies);
        response.setHeader('Cache-Control', 'no-store');
        response.setHeader('X-Content-Type-Options', 'nosniff');
        response.end(await result.text());
        return;
      }

      if (allowDemo && request.method === 'POST' && url.pathname === '/api/demo/session') {
        const address = clientIp(request);
        const previous = rate.get(address);
        const now = Date.now();
        const bucket = previous && now - previous.start < 60000 ? previous : { start: now, count: 0 };
        bucket.count++;
        rate.set(address, bucket);
        requireThat(bucket.count <= 120, 'Too many session requests. Try again shortly.', 429);

        const body = await bodyOf(request);
        requireThat(body && ['Student', 'Teacher'].includes(body.role), 'Choose Student or Teacher.');
        const userId = body.role === 'Teacher' ? 'MC' : body.studentId ?? 'CS2401';
        requireThat(typeof userId === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(userId), 'Invalid demo identity.');
        const user = await store.sql.get('SELECT * FROM users WHERE id=? AND role=?', userId, body.role);
        requireThat(user, 'Unknown demo identity.');

        const token = randomBytes(32).toString('hex');
        await store.sql.run('DELETE FROM sessions WHERE expires<?', now);
        await store.sql.run('INSERT INTO sessions VALUES(?,?,?)', hash(token), user.id, now + 24 * 60 * 60 * 1000);

        const cookieFlags = `scholarly_demo=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400${isSecureRequest(request) ? '; Secure' : ''}`;
        response.setHeader('Set-Cookie', cookieFlags);
        return send(response, 201, { token, user: { id: user.id, name: user.name, role: user.role }, mode: 'local-demo' });
      }

      const match = /^Bearer ([a-f0-9]{64})$/.exec(request.headers.authorization ?? '');
      const cookieDemo = parseCookie(request.headers.cookie, 'scholarly_demo');
      const demoToken = match?.[1] ?? (cookieDemo && /^[a-f0-9]{64}$/.test(cookieDemo) ? cookieDemo : null);

      const headers = new Headers();
      if (request.headers.cookie) headers.set('cookie', request.headers.cookie);
      const session = await auth.api.getSession({ headers });
      const user = session
        ? await store.sql.get('SELECT * FROM users WHERE id=?', session.user.workspaceId)
        : allowDemo && demoToken
          ? await store.sql.get(
            'SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires>?',
            hash(demoToken),
            Date.now()
          )
          : null;
      requireThat(user, 'Sign in to access your workspace.', 401);

      if (request.method === 'PATCH' && url.pathname.startsWith('/api/students/') && url.pathname.endsWith('/roll-no')) {
        const studentId = decodeURIComponent(url.pathname.slice('/api/students/'.length, -'/roll-no'.length));
        const body = await bodyOf(request);
        return send(response, 200, await store.updateRollNo(user, studentId, body?.rollNo));
      }
      if (request.method === 'PATCH' && url.pathname.startsWith('/api/students/') && url.pathname.endsWith('/class')) {
        const studentId = decodeURIComponent(url.pathname.slice('/api/students/'.length, -'/class'.length));
        const body = await bodyOf(request);
        const updated = await store.updateStudentClass(user, studentId, body?.className);
        await store.chat.ensureClassChannel(updated.className);
        return send(response, 200, updated);
      }

      if (request.method === 'GET' && url.pathname === '/api/institutes') {
        return send(response, 200, await store.institutes.listInstitutes());
      }
      if (request.method === 'GET' && url.pathname === '/api/workspace') {
        return send(response, 200, await store.snapshot(user));
      }
      if (request.method === 'PATCH' && url.pathname === '/api/workspace') {
        const body = await bodyOf(request);
        const result = await store.update(user, body);
        if (user.role === 'Teacher') {
          if ('assignments' in (body?.changes ?? {})) {
            const latest = result.assignments[result.assignments.length - 1];
            if (latest && !latest.closed) {
              await store.notifications.pushToClass(user.id, latest.className || 'CS 2A', {
                kind: 'assignment',
                title: `Assignment updated: ${latest.title}`,
                detail: `${latest.subject} · Due ${latest.date}`,
                dest: 'Deadlines'
              });
            }
          }
          if ('assessments' in (body?.changes ?? {})) {
            const published = result.assessments.filter(a => a.published);
            if (published.length > 0) {
              const sample = published[published.length - 1];
              await store.notifications.pushToClass(user.id, sample.className || 'CS 2A', {
                kind: 'marks',
                title: `Marks updated: ${sample.subject} (${sample.kind})`,
                detail: 'Check your published marks and SGPA projection.',
                dest: 'Marks'
              });
            }
          }
        }
        return send(response, 200, result);
      }
      if (request.method === 'GET' && url.pathname === '/api/planner') {
        return send(response, 200, await store.planner.get(user));
      }
      if (request.method === 'POST' && url.pathname === '/api/planner/generate') {
        return send(response, 200, await store.planner.generate(user, await store.snapshot(user), await bodyOf(request)));
      }
      if (request.method === 'PUT' && url.pathname === '/api/planner/preferences') {
        return send(response, 200, await store.planner.updatePreferences(user, await bodyOf(request)));
      }
      if (request.method === 'PATCH' && url.pathname.startsWith('/api/planner/blocks/')) {
        const blockId = decodeURIComponent(url.pathname.slice('/api/planner/blocks/'.length));
        return send(response, 200, await store.planner.updateBlock(user, blockId, await bodyOf(request)));
      }

      if (request.method === 'POST' && url.pathname === '/api/institutes') {
        return send(response, 201, await store.institutes.createInstitute(user, await bodyOf(request)));
      }
      if (request.method === 'POST' && url.pathname === '/api/institutes/join') {
        return send(response, 200, await store.institutes.joinInstitute(user, await bodyOf(request)));
      }
      if (request.method === 'POST' && url.pathname === '/api/institutes/regenerate-teacher-code') {
        return send(response, 200, await store.institutes.regenerateTeacherCode(user));
      }

      if (request.method === 'GET' && url.pathname === '/api/courses') {
        return send(response, 200, await store.courses.getCourses(user));
      }
      if (request.method === 'GET' && url.pathname.startsWith('/api/courses/') && url.pathname.endsWith('/students')) {
        const courseId = decodeURIComponent(url.pathname.slice('/api/courses/'.length, -'/students'.length));
        return send(response, 200, await store.courses.getCourseStudents(user, courseId));
      }
      if (request.method === 'POST' && url.pathname === '/api/courses/join') {
        const body = await bodyOf(request);
        return send(response, 200, await store.courses.requestJoin(user, body?.code));
      }
      if (request.method === 'GET' && url.pathname === '/api/courses/pending') {
        return send(response, 200, await store.courses.getPendingRequests(user));
      }
      if (request.method === 'POST' && url.pathname === '/api/courses/respond') {
        return send(response, 200, await store.courses.respondRequest(user, await bodyOf(request)));
      }
      if (request.method === 'POST' && url.pathname === '/api/courses/respond-all') {
        return send(response, 200, await store.courses.respondAllPending(user));
      }
      if (request.method === 'POST' && url.pathname === '/api/courses/regenerate-code') {
        const body = await bodyOf(request);
        return send(response, 200, await store.courses.regenerateCode(user, body?.courseId));
      }
      if (request.method === 'POST' && url.pathname === '/api/courses/toggle-open') {
        const body = await bodyOf(request);
        return send(response, 200, await store.courses.toggleOpen(user, body?.courseId, body?.isOpen));
      }
      if (request.method === 'POST' && url.pathname === '/api/courses/create') {
        const created = await store.courses.createCourse(user, await bodyOf(request));
        await store.chat.ensureClassChannel(created.className);
        return send(response, 201, created);
      }

      if (request.method === 'GET' && url.pathname === '/api/materials') {
        return send(response, 200, await store.materials.listMaterials(user));
      }
      if (request.method === 'POST' && url.pathname === '/api/materials') {
        const matKey = 'mat:' + user.id;
        const now2 = Date.now();
        const prev2 = rate.get(matKey);
        const bucket2 = prev2 && now2 - prev2.start < 60000 ? prev2 : { start: now2, count: 0 };
        bucket2.count++;
        rate.set(matKey, bucket2);
        requireThat(bucket2.count <= 20, 'Too many uploads. Try again in a minute.', 429);
        const body = await bodyOf(request, 12 * 1024 * 1024);
        const uploaded = await store.materials.uploadMaterial(user, body);
        await store.notifications.pushToClass(user.id, uploaded.className, {
          kind: 'material',
          title: `New material: ${uploaded.title}`,
          detail: `${uploaded.subject} · ${uploaded.className}`,
          dest: 'Study Materials'
        });
        return send(response, 201, uploaded);
      }
      if (request.method === 'DELETE' && url.pathname.startsWith('/api/materials/')) {
        const materialId = decodeURIComponent(url.pathname.slice('/api/materials/'.length));
        return send(response, 200, await store.materials.deleteMaterial(user, materialId));
      }
      if (request.method === 'GET' && url.pathname.startsWith('/api/materials/') && url.pathname.endsWith('/download')) {
        const materialId = decodeURIComponent(url.pathname.slice('/api/materials/'.length, -'/download'.length));
        const file = await store.materials.downloadMaterial(user, materialId);
        response.writeHead(200, {
          'Content-Type': file.mimeType,
          'Content-Disposition': `attachment; filename="${file.fileName.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
          'Content-Length': file.content.length,
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
          'Cross-Origin-Resource-Policy': 'same-origin'
        });
        response.end(file.content);
        return;
      }

      if (request.method === 'GET' && url.pathname === '/api/papers') {
        return send(response, 200, await store.papers.listPapers(user));
      }
      if (request.method === 'POST' && url.pathname === '/api/papers') {
        const pKey = 'pap:' + user.id;
        const now3 = Date.now();
        const prev3 = rate.get(pKey);
        const bucket3 = prev3 && now3 - prev3.start < 60000 ? prev3 : { start: now3, count: 0 };
        bucket3.count++;
        rate.set(pKey, bucket3);
        requireThat(bucket3.count <= 20, 'Too many uploads. Try again in a minute.', 429);
        const body = await bodyOf(request, 12 * 1024 * 1024);
        return send(response, 201, await store.papers.uploadPaper(user, body));
      }
      if (request.method === 'GET' && url.pathname.startsWith('/api/papers/') && url.pathname.endsWith('/download')) {
        const paperId = decodeURIComponent(url.pathname.slice('/api/papers/'.length, -'/download'.length));
        const file = await store.papers.downloadPaper(user, paperId);
        const disposition = url.searchParams.get('inline') === '1' ? 'inline' : 'attachment';
        response.writeHead(200, {
          'Content-Type': file.mimeType,
          'Content-Disposition': `${disposition}; filename="${file.fileName.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
          'Content-Length': file.content.length,
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
          'Cross-Origin-Resource-Policy': 'same-origin'
        });
        response.end(file.content);
        return;
      }
      if (request.method === 'GET' && url.pathname.startsWith('/api/papers/') && url.pathname.endsWith('/review')) {
        const paperId = decodeURIComponent(url.pathname.slice('/api/papers/'.length, -'/review'.length));
        return send(response, 200, await store.papers.getReview(user, paperId));
      }
      if (request.method === 'PUT' && url.pathname.startsWith('/api/papers/') && url.pathname.endsWith('/review')) {
        const paperId = decodeURIComponent(url.pathname.slice('/api/papers/'.length, -'/review'.length));
        const body = await bodyOf(request);
        return send(response, 200, await store.papers.saveReview(user, paperId, body?.scores));
      }
      if (request.method === 'PATCH' && url.pathname.startsWith('/api/papers/')) {
        const paperId = decodeURIComponent(url.pathname.slice('/api/papers/'.length));
        const updated = await store.papers.updatePaper(user, paperId, await bodyOf(request));
        if (updated.released && updated.completed) {
          await store.notifications.pushToClass(user.id, updated.className, {
            kind: 'paper',
            title: `Paper released: ${updated.subject} · ${updated.title}`,
            detail: 'Unlocked for review and adaptive drills.',
            dest: 'Question Papers'
          });
        }
        return send(response, 200, updated);
      }
      if (request.method === 'DELETE' && url.pathname.startsWith('/api/papers/')) {
        const paperId = decodeURIComponent(url.pathname.slice('/api/papers/'.length));
        return send(response, 200, await store.papers.deletePaper(user, paperId));
      }

      if (request.method === 'GET' && url.pathname === '/api/quiz/mastery') {
        return send(response, 200, await store.quiz.getMastery(user));
      }
      if (request.method === 'POST' && url.pathname === '/api/quiz/generate') {
        return send(response, 200, await store.quiz.generateQuiz(user, await bodyOf(request)));
      }
      if (request.method === 'POST' && url.pathname === '/api/quiz/attempt') {
        return send(response, 201, await store.quiz.submitAttempt(user, await bodyOf(request)));
      }

      if (request.method === 'GET' && url.pathname === '/api/academics/config') {
        return send(response, 200, await store.academics.getConfig());
      }
      if (request.method === 'PUT' && url.pathname === '/api/academics/config') {
        return send(response, 200, await store.academics.updateConfig(user, await bodyOf(request)));
      }
      if (request.method === 'GET' && url.pathname === '/api/analytics/misconceptions') {
        return send(response, 200, await store.academics.misconceptions(user));
      }

      if (request.method === 'GET' && url.pathname === '/api/submissions') {
        return send(response, 200, await store.submissions.listSubmissions(user));
      }
      if (request.method === 'POST' && url.pathname === '/api/submissions') {
        const body = await bodyOf(request, 12 * 1024 * 1024);
        return send(response, 201, await store.submissions.submitWork(user, body, store.notifications.pushNotification));
      }
      if (request.method === 'GET' && url.pathname.startsWith('/api/submissions/') && url.pathname.endsWith('/download')) {
        const rest = url.pathname.slice('/api/submissions/'.length, -'/download'.length);
        const [assignmentId, studentId] = rest.split('/').map(decodeURIComponent);
        const file = await store.submissions.downloadAttachment(user, assignmentId, studentId);
        response.writeHead(200, {
          'Content-Type': file.mimeType,
          'Content-Disposition': `attachment; filename="${file.fileName.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
          'Content-Length': file.content.length,
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
          'Cross-Origin-Resource-Policy': 'same-origin'
        });
        response.end(file.content);
        return;
      }
      if (request.method === 'PATCH' && url.pathname.startsWith('/api/submissions/') && url.pathname.endsWith('/grade')) {
        const rest = url.pathname.slice('/api/submissions/'.length, -'/grade'.length);
        const [assignmentId, studentId] = rest.split('/').map(decodeURIComponent);
        const body = await bodyOf(request);
        return send(response, 200, await store.submissions.gradeSubmission(user, assignmentId, studentId, body, store.notifications.pushNotification));
      }

      if (request.method === 'GET' && url.pathname === '/api/notifications') {
        return send(response, 200, await store.notifications.listNotifications(user));
      }
      if (request.method === 'POST' && url.pathname === '/api/notifications/read') {
        const body = await bodyOf(request);
        return send(response, 200, await store.notifications.markRead(user, body?.id));
      }

      if (request.method === 'GET' && url.pathname === '/api/interventions') {
        return send(response, 200, await store.notifications.listInterventions(user));
      }
      if (request.method === 'POST' && url.pathname === '/api/interventions') {
        return send(response, 201, await store.notifications.createIntervention(user, await bodyOf(request)));
      }
      if (request.method === 'PATCH' && url.pathname.startsWith('/api/interventions/')) {
        const id = decodeURIComponent(url.pathname.slice('/api/interventions/'.length));
        return send(response, 200, await store.notifications.updateIntervention(user, id, await bodyOf(request)));
      }

      if (request.method === 'GET' && url.pathname === '/api/chat/channels') {
        return send(response, 200, await store.chat.listChannels(user));
      }
      if (request.method === 'POST' && url.pathname === '/api/chat/channels') {
        return send(response, 201, await store.chat.createChannel(user, await bodyOf(request)));
      }
      if (request.method === 'DELETE' && url.pathname.startsWith('/api/chat/channels/')) {
        const id = decodeURIComponent(url.pathname.slice('/api/chat/channels/'.length));
        return send(response, 200, await store.chat.deleteChannel(user, id));
      }
      if (request.method === 'POST' && url.pathname === '/api/chat/join') {
        const body = await bodyOf(request);
        return send(response, 200, await store.chat.joinByCode(user, body?.code));
      }
      if (request.method === 'POST' && url.pathname === '/api/chat/leave') {
        const body = await bodyOf(request);
        return send(response, 200, await store.chat.leaveChannel(user, body?.channelId));
      }
      if (request.method === 'POST' && url.pathname === '/api/chat/regenerate-code') {
        const body = await bodyOf(request);
        return send(response, 200, await store.chat.regenerateInviteCode(user, body?.channelId));
      }
      if (request.method === 'POST' && url.pathname === '/api/chat/pin') {
        const body = await bodyOf(request);
        return send(response, 200, await store.chat.pinMessage(user, body?.channelId, body?.messageId));
      }
      if (request.method === 'POST' && url.pathname === '/api/chat/reactions') {
        const body = await bodyOf(request);
        return send(response, 200, await store.chat.toggleReaction(user, body?.messageId, body?.emoji));
      }
      if (request.method === 'GET' && url.pathname === '/api/chat/messages') {
        const channelId = url.searchParams.get('channelId') ?? '';
        return send(response, 200, await store.chat.listMessages(user, channelId));
      }
      if (request.method === 'POST' && url.pathname === '/api/chat/messages') {
        return send(response, 201, await store.chat.postMessage(user, await bodyOf(request)));
      }
      if (request.method === 'DELETE' && url.pathname.startsWith('/api/chat/messages/')) {
        const id = decodeURIComponent(url.pathname.slice('/api/chat/messages/'.length));
        return send(response, 200, await store.chat.deleteMessage(user, id));
      }

      if (allowDemo && demoToken && request.method === 'DELETE' && url.pathname === '/api/demo/session') {
        await store.sql.run('DELETE FROM sessions WHERE token_hash=?', hash(demoToken));
        response.setHeader(
          'Set-Cookie',
          `scholarly_demo=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${isSecureRequest(request) ? '; Secure' : ''}`
        );
        return send(response, 200, { ok: true });
      }
      throw new ApiError(404, 'API route not found.');
    } catch (error) {
      if (!(error instanceof ApiError)) console.error('API request failed:', error);
      if (!response.headersSent) {
        send(
          response,
          error instanceof ApiError ? error.status : 500,
          { error: error instanceof ApiError ? error.message : 'The server could not complete this request.' }
        );
      }
    }
  });
  server.requestTimeout = 15000;
  server.headersTimeout = 10000;
  return {
    server,
    get store() {
      return store;
    },
    get auth() {
      return auth;
    },
    ready,
    async close() {
      await ready;
      await new Promise((resolveClose, rejectClose) => server.close(error => (error ? rejectClose(error) : resolveClose())));
      if (store) await store.close();
    }
  };
}
