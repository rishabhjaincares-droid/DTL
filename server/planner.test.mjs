import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from './app.mjs';

const ORIGIN = 'http://127.0.0.1:5173';

async function api(baseUrl, path, { method = 'GET', token, body } = {}) {
  const headers = { ...(token ? { Authorization: `Bearer ${token}` } : {}) };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    headers.Origin = ORIGIN;
  }
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const data = await res.json();
  return { status: res.status, data };
}

async function startTestApp(plannerOptions) {
  const app = createApp({ allowDemo: true, plannerOptions });
  await app.ready;
  await new Promise(resolve => app.server.listen(0, '127.0.0.1', resolve));
  const { port } = app.server.address();
  return { app, baseUrl: `http://127.0.0.1:${port}` };
}

test('LLM planner generates validated blocks via Gemini, preserves locked blocks, and persists preferences', async () => {
  const seenPrompts = [];
  const mockFetch = async (_url, init) => {
    const payload = JSON.parse(init.body);
    seenPrompts.push(payload.contents[0].parts[0].text);
    return {
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    summary: 'Prioritized Data Structures and Database Systems around your 90m evening budget.',
                    blocks: [
                      {
                        sourceId: '1',
                        title: 'Draft 3NF normalization schema',
                        subject: 'Database Systems',
                        date: '2026-02-16',
                        startTime: '18:00',
                        durationMinutes: 45,
                        rationale: 'High priority and due 17 Feb.',
                        microSteps: ['List functional dependencies', 'Verify 3NF decomposition'],
                        tag: 'Teacher'
                      },
                      {
                        sourceId: '4',
                        title: 'BFS & DFS graph traversal drill',
                        subject: 'Data Structures',
                        date: '2026-02-17',
                        startTime: '18:00',
                        durationMinutes: 45,
                        rationale: 'Boosts weak graph topic before mock test.',
                        microSteps: ['Trace BFS queue', 'Trace DFS recursion'],
                        tag: 'Personal'
                      }
                    ]
                  })
                }
              ]
            }
          }
        ]
      })
    };
  };

  const { app, baseUrl } = await startTestApp({
    fetchImpl: mockFetch,
    env: { GEMINI_API_KEY: 'test-gemini-key', LLM_MODEL: 'gemini-2.5-flash' }
  });

  try {
    const session = await api(baseUrl, '/api/demo/session', { method: 'POST', body: { role: 'Student' } });
    assert.equal(session.status, 201);
    const token = session.data.token;

    const initial = await api(baseUrl, '/api/planner', { token });
    assert.equal(initial.status, 200);
    assert.equal(initial.data.llmAvailable, true);
    assert.equal(initial.data.llmProvider, 'gemini');

    const prefsRes = await api(baseUrl, '/api/planner/preferences', {
      method: 'PUT',
      token,
      body: { weekdayMinutes: 90, weekendMinutes: 180, preferredStartHour: 18, blockMinutes: 45, focusMode: 'deadline_crunch' }
    });
    assert.equal(prefsRes.status, 200);
    assert.equal(prefsRes.data.preferences.weekdayMinutes, 90);
    assert.equal(prefsRes.data.preferences.focusMode, 'deadline_crunch');

    const genRes = await api(baseUrl, '/api/planner/generate', {
      method: 'POST',
      token,
      body: { instruction: 'Focus on DB tonight', referenceDate: '2026-02-16' }
    });
    assert.equal(genRes.status, 200);
    assert.equal(genRes.data.meta.engine, 'gemini');
    assert.equal(genRes.data.blocks.length, 2);
    assert.match(seenPrompts[0], /Focus on DB tonight/);
    assert.match(seenPrompts[0], /Database normalization report/);

    // Lock the first block and complete it, then replan
    const firstId = genRes.data.blocks[0].id;
    const patchRes = await api(baseUrl, `/api/planner/blocks/${firstId}`, {
      method: 'PATCH',
      token,
      body: { locked: true, status: 'completed' }
    });
    assert.equal(patchRes.status, 200);
    assert.equal(patchRes.data.blocks[0].locked, true);
    assert.equal(patchRes.data.blocks[0].status, 'completed');

    const replanRes = await api(baseUrl, '/api/planner/generate', {
      method: 'POST',
      token,
      body: { instruction: 'Replan remaining', referenceDate: '2026-02-16' }
    });
    assert.equal(replanRes.status, 200);
    assert.ok(replanRes.data.blocks.some(b => b.id === firstId && b.locked && b.status === 'completed'));
  } finally {
    await app.close();
  }
});

test('LLM planner falls back gracefully when LLM fails and supports Teacher context', async () => {
  const failingFetch = async () => ({ ok: false, status: 503, json: async () => ({}) });

  const { app, baseUrl } = await startTestApp({
    fetchImpl: failingFetch,
    env: { OPENAI_API_KEY: 'test-openai-key' }
  });

  try {
    const session = await api(baseUrl, '/api/demo/session', { method: 'POST', body: { role: 'Teacher' } });
    assert.equal(session.status, 201);
    const token = session.data.token;

    const genRes = await api(baseUrl, '/api/planner/generate', {
      method: 'POST',
      token,
      body: { instruction: 'Prioritize grading', referenceDate: '2026-02-16' }
    });
    assert.equal(genRes.status, 200);
    assert.equal(genRes.data.meta.engine, 'fallback');
    assert.match(genRes.data.meta.fallbackReason, /503/);
    assert.ok(genRes.data.blocks.length >= 1);
    assert.ok(genRes.data.blocks.some(b => b.tag === 'Grading' || b.tag === 'Class'));
  } finally {
    await app.close();
  }
});
