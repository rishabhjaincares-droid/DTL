import { randomUUID } from 'node:crypto';
import { ApiError, requireThat } from './validation.mjs';

const DEFAULT_PREFERENCES = {
  weekdayMinutes: 120,
  weekendMinutes: 240,
  preferredStartHour: 17,
  blockMinutes: 45,
  focusMode: 'balanced'
};

const VALID_FOCUS_MODES = new Set(['balanced', 'deadline_crunch', 'exam_prep']);
const VALID_STATUSES = new Set(['planned', 'completed', 'skipped']);

function clampInt(value, min, max, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function formatHour(hour, minute = 0) {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function addMinutesToTime(startTime, minutes) {
  const [h, m] = startTime.split(':').map(Number);
  const total = h * 60 + m + minutes;
  return formatHour(Math.floor(total / 60) % 24, total % 60);
}

function addDays(dateStr, offset) {
  const date = new Date(`${dateStr}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

function isWeekend(dateStr) {
  const day = new Date(`${dateStr}T12:00:00Z`).getUTCDay();
  return day === 0 || day === 6;
}

export function normalizePreferences(raw = {}) {
  return {
    weekdayMinutes: clampInt(raw.weekdayMinutes, 30, 600, DEFAULT_PREFERENCES.weekdayMinutes),
    weekendMinutes: clampInt(raw.weekendMinutes, 30, 720, DEFAULT_PREFERENCES.weekendMinutes),
    preferredStartHour: clampInt(raw.preferredStartHour, 6, 22, DEFAULT_PREFERENCES.preferredStartHour),
    blockMinutes: clampInt(raw.blockMinutes, 15, 120, DEFAULT_PREFERENCES.blockMinutes),
    focusMode: VALID_FOCUS_MODES.has(raw.focusMode) ? raw.focusMode : DEFAULT_PREFERENCES.focusMode
  };
}

function normalizeBlock(raw, fallbackDate) {
  if (!raw || typeof raw !== 'object') return null;
  const title = typeof raw.title === 'string' ? raw.title.trim().slice(0, 140) : '';
  if (!title) return null;
  const date = typeof raw.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.date) ? raw.date : fallbackDate;
  const startTime = typeof raw.startTime === 'string' && /^\d{2}:\d{2}$/.test(raw.startTime) ? raw.startTime : '17:00';
  const durationMinutes = clampInt(raw.durationMinutes, 15, 180, 45);
  const subject = typeof raw.subject === 'string' && raw.subject.trim() ? raw.subject.trim().slice(0, 80) : 'General';
  const rationale = typeof raw.rationale === 'string' && raw.rationale.trim()
    ? raw.rationale.trim().slice(0, 220)
    : 'Scheduled based on upcoming deadlines and study capacity.';
  const tag = typeof raw.tag === 'string' && raw.tag.trim() ? raw.tag.trim().slice(0, 32) : 'Study';
  const microSteps = Array.isArray(raw.microSteps)
    ? raw.microSteps.filter(step => typeof step === 'string' && step.trim()).map(step => step.trim().slice(0, 120)).slice(0, 4)
    : [];

  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim().slice(0, 64) : `blk_${randomUUID().slice(0, 8)}`,
    sourceId: typeof raw.sourceId === 'string' && raw.sourceId.trim() ? raw.sourceId.trim().slice(0, 64) : null,
    title,
    subject,
    date,
    startTime,
    endTime: addMinutesToTime(startTime, durationMinutes),
    durationMinutes,
    rationale,
    microSteps: microSteps.length ? microSteps : ['Review task requirements', 'Complete core work', 'Do a quick final check'],
    tag,
    status: VALID_STATUSES.has(raw.status) ? raw.status : 'planned',
    locked: Boolean(raw.locked)
  };
}

export function detectLlmConfig(env = process.env) {
  const explicitProvider = env.LLM_PROVIDER?.toLowerCase();
  const geminiKey = env.GEMINI_API_KEY || (explicitProvider === 'gemini' ? env.LLM_API_KEY : '');
  const openaiKey = env.OPENAI_API_KEY || (explicitProvider === 'openai' ? env.LLM_API_KEY : '');

  if (geminiKey && explicitProvider !== 'openai') {
    return {
      configured: true,
      provider: 'gemini',
      model: env.LLM_MODEL || 'gemini-2.5-flash',
      apiKey: geminiKey,
      baseUrl: env.LLM_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta'
    };
  }
  if (openaiKey) {
    return {
      configured: true,
      provider: 'openai',
      model: env.LLM_MODEL || 'gpt-4o-mini',
      apiKey: openaiKey,
      baseUrl: env.LLM_BASE_URL || 'https://api.openai.com/v1'
    };
  }
  return { configured: false, provider: 'fallback', model: 'deterministic-v1' };
}

function buildPlanningContext(snapshot, preferences, lockedBlocks, instruction, referenceDate, weakQuizTopics = []) {
  const isTeacher = snapshot.user.role === 'Teacher';
  if (isTeacher) {
    const openTasks = (snapshot.tasks ?? []).filter(t => !t.done);
    const activeAssignments = (snapshot.assignments ?? []).filter(a => !a.closed);
    const studentList = snapshot.academics?.students ?? snapshot.academics?.overview ?? [];
    const atRiskStudents = studentList.filter(s => {
      const avg = s.semesterAverage ?? s.average;
      const att = s.attendancePercent ?? s.attendance;
      return (avg !== null && avg !== undefined && avg < 75) || (att !== null && att !== undefined && att < 75);
    });
    return {
      role: 'Teacher',
      referenceDate,
      preferences,
      instruction: instruction || '',
      lockedBlocks: lockedBlocks.map(b => ({ title: b.title, date: b.date, startTime: b.startTime, durationMinutes: b.durationMinutes })),
      openTasks: openTasks.map(t => ({ id: t.id, title: t.title, category: t.category, date: t.date, time: t.time, notes: t.notes })),
      activeAssignments: activeAssignments.map(a => ({ id: a.id, title: a.title, subject: a.subject, date: a.date, submitted: a.submitted, total: a.total })),
      atRiskStudents: atRiskStudents.map((s, i) => ({
        label: `Student ${String.fromCharCode(65 + i)}`,
        average: s.semesterAverage ?? s.average ?? null,
        attendance: s.attendancePercent ?? s.attendance ?? null
      }))
    };
  }

  const openDeadlines = (snapshot.deadlines ?? []).filter(d => d.status !== 'Completed');
  const studentRecord = snapshot.academics?.students?.[0];
  const rawSubjects = studentRecord?.subjects ?? snapshot.academics?.subjects ?? [];
  const subjectPerformance = rawSubjects.map(s => ({
    subject: s.subject ?? s.name,
    averagePercent: s.percent ?? s.average ?? null,
    attendancePercent: s.attendancePercent ?? null
  }));
  return {
    role: 'Student',
    referenceDate,
    preferences,
    instruction: instruction || '',
    lockedBlocks: lockedBlocks.map(b => ({ title: b.title, date: b.date, startTime: b.startTime, durationMinutes: b.durationMinutes })),
    openDeadlines: openDeadlines.map(d => ({
      id: d.id, title: d.title, subject: d.subject, date: d.date, time: d.time, priority: d.priority, origin: d.origin, status: d.status, notes: d.notes
    })),
    subjectPerformance,
    weakQuizTopics
  };
}

function buildPrompt(context) {
  return [
    `You are an expert EdTech academic study & workload planner for a ${context.role}.`,
    `Generate a realistic, actionable 5-day plan starting from ${context.referenceDate}.`,
    `Rules:`,
    `1. Respect daily capacity: max ${context.preferences.weekdayMinutes} mins on weekdays and ${context.preferences.weekendMinutes} mins on weekends.`,
    `2. Default block length is ${context.preferences.blockMinutes} mins starting around ${formatHour(context.preferences.preferredStartHour)}.`,
    `3. Focus mode is "${context.preferences.focusMode}".`,
    `4. Do NOT overlap or duplicate any lockedBlocks already scheduled.`,
    `5. Prioritize overdue/imminent deadlines, high priority items, and weak subjects (< 75% average or attendance).`,
    `6. If the user gave a specific instruction ("${context.instruction || 'None'}"), follow it strictly.`,
    `7. Return ONLY valid JSON matching this exact schema:`,
    `{"summary":"1-sentence plan overview","blocks":[{"sourceId":"optional matching id or null","title":"concise block title","subject":"subject or category","date":"YYYY-MM-DD","startTime":"HH:MM","durationMinutes":45,"rationale":"why scheduled here","microSteps":["step 1","step 2","step 3"],"tag":"Teacher|Personal|Weak Topic|Grading|Class"}]}`,
    `Context JSON:`,
    JSON.stringify(context)
  ].join('\n');
}

async function callLlm(config, prompt, fetchImpl = fetch) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    let text = '';
    if (config.provider === 'gemini') {
      const url = `${config.baseUrl}/models/${encodeURIComponent(config.model)}:generateContent?key=${encodeURIComponent(config.apiKey)}`;
      const res = await fetchImpl(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.3 }
        }),
        signal: controller.signal
      });
      if (!res.ok) throw new Error(`Gemini API returned ${res.status}`);
      const data = await res.json();
      text = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    } else if (config.provider === 'openai') {
      const url = `${config.baseUrl.replace(/\/$/, '')}/chat/completions`;
      const res = await fetchImpl(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${config.apiKey}`
        },
        body: JSON.stringify({
          model: config.model,
          temperature: 0.3,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: 'You are a precise academic planner that outputs valid JSON only.' },
            { role: 'user', content: prompt }
          ]
        }),
        signal: controller.signal
      });
      if (!res.ok) throw new Error(`OpenAI API returned ${res.status}`);
      const data = await res.json();
      text = data?.choices?.[0]?.message?.content ?? '';
    }
    const parsed = JSON.parse(text);
    if (!parsed || !Array.isArray(parsed.blocks)) throw new Error('LLM output missing blocks array.');
    return parsed;
  } finally {
    clearTimeout(timeout);
  }
}

export function generateDeterministicPlan(context) {
  const { preferences, referenceDate, lockedBlocks } = context;
  const usedByDay = new Map();
  const blocks = [];

  for (const b of lockedBlocks) {
    usedByDay.set(b.date, (usedByDay.get(b.date) ?? 0) + b.durationMinutes);
  }

  const nextSlotForDay = (dateStr, duration) => {
    const cap = isWeekend(dateStr) ? preferences.weekendMinutes : preferences.weekdayMinutes;
    const used = usedByDay.get(dateStr) ?? 0;
    if (used + duration > cap) return null;
    const startMinutes = preferences.preferredStartHour * 60 + used;
    usedByDay.set(dateStr, used + duration);
    return formatHour(Math.floor(startMinutes / 60) % 24, startMinutes % 60);
  };

  const candidates = [];
  if (context.role === 'Teacher') {
    for (const a of context.activeAssignments ?? []) {
      if (a.submitted > 0) {
        candidates.push({
          sourceId: a.id,
          title: `Review ${a.title} submissions (${a.submitted}/${a.total})`,
          subject: a.subject,
          dueDate: a.date,
          priorityScore: 90,
          tag: 'Grading',
          rationale: `${a.submitted} submissions ready to grade before ${a.date}.`,
          microSteps: ['Open submitted PDFs', 'Grade against rubric', 'Publish feedback notes']
        });
      }
    }
    for (const t of context.openTasks ?? []) {
      candidates.push({
        sourceId: t.id,
        title: t.title,
        subject: t.category,
        dueDate: t.date,
        priorityScore: 75,
        tag: t.category === 'Grading' ? 'Grading' : 'Personal',
        rationale: `Scheduled ahead of ${t.date} (${t.category}).`,
        microSteps: [t.notes || 'Review task checklist', 'Complete primary deliverable']
      });
    }
    if ((context.atRiskStudents ?? []).length > 0) {
      candidates.push({
        sourceId: null,
        title: `Check in with ${context.atRiskStudents.length} at-risk students`,
        subject: 'Class Intervention',
        dueDate: addDays(referenceDate, 2),
        priorityScore: 80,
        tag: 'Class',
        rationale: `${context.atRiskStudents.map((s, i) => (s.label || String.fromCharCode(65 + i))).join(', ')} below 75% average or attendance.`,
        microSteps: ['Review attendance & test trends', 'Assign targeted practice set']
      });
    }
  } else {
    const weakSubjects = new Set(
      (context.subjectPerformance ?? [])
        .filter(s => (s.averagePercent !== null && s.averagePercent < 75) || (s.attendancePercent !== null && s.attendancePercent < 75))
        .map(s => s.subject)
    );
    const priorityRank = { High: 30, Medium: 20, Low: 10 };
    for (const d of context.openDeadlines ?? []) {
      const daysUntil = Math.max(0, Math.round((new Date(`${d.date}T12:00:00Z`) - new Date(`${referenceDate}T12:00:00Z`)) / 86400000));
      const urgency = Math.max(0, 50 - daysUntil * 8);
      const boost = weakSubjects.has(d.subject) ? 15 : 0;
      const modeBoost = context.preferences.focusMode === 'deadline_crunch' && daysUntil <= 2 ? 20 : 0;
      candidates.push({
        sourceId: d.id,
        title: d.title,
        subject: d.subject,
        dueDate: d.date,
        priorityScore: urgency + (priorityRank[d.priority] ?? 15) + boost + modeBoost,
        tag: d.origin === 'Teacher assigned' ? 'Teacher' : 'Personal',
        rationale: `${d.priority} priority · Due ${d.date}${weakSubjects.has(d.subject) ? ' · Weak subject boost' : ''}.`,
        microSteps: [
          d.notes ? d.notes.slice(0, 90) : `Review ${d.subject} requirements`,
          'Complete core draft / problem set',
          'Verify & mark progress'
        ]
      });
    }
    for (const subj of weakSubjects) {
      candidates.push({
        sourceId: null,
        title: `Targeted revision: ${subj}`,
        subject: subj,
        dueDate: addDays(referenceDate, 4),
        priorityScore: context.preferences.focusMode === 'exam_prep' ? 85 : 55,
        tag: 'Weak Topic',
        rationale: `Recommended because ${subj} average or attendance is below 75%.`,
        microSteps: ['Review weak topic notes', 'Solve 5 practice questions', 'Check mistakes']
      });
    }
    for (const qt of context.weakQuizTopics ?? []) {
      candidates.push({
        sourceId: null,
        title: `Concept drill: ${qt.topic}`,
        subject: qt.subject,
        dueDate: addDays(referenceDate, 2),
        priorityScore: 78,
        tag: 'Weak Topic',
        rationale: `Recent micro-quiz score in ${qt.topic} was ${qt.percent}% (below 75%).`,
        microSteps: ['Review missed quiz explanations', `Re-attempt ${qt.topic} micro-quiz`, 'Write 2 summary notes']
      });
    }
  }

  candidates.sort((a, b) => b.priorityScore - a.priorityScore || a.dueDate.localeCompare(b.dueDate));

  for (const item of candidates) {
    if (blocks.length >= 8) break;
    for (let offset = 0; offset < 5; offset++) {
      const day = addDays(referenceDate, offset);
      const startTime = nextSlotForDay(day, preferences.blockMinutes);
      if (startTime) {
        const normalized = normalizeBlock({
          ...item,
          date: day,
          startTime,
          durationMinutes: preferences.blockMinutes
        }, day);
        if (normalized) blocks.push(normalized);
        break;
      }
    }
  }

  return {
    summary: context.instruction
      ? `Smart fallback plan adjusted for "${context.instruction.slice(0, 60)}" across ${blocks.length} blocks.`
      : `Prioritized ${blocks.length} focused blocks within your ${preferences.weekdayMinutes}m/day budget.`,
    blocks
  };
}

export async function createPlanner(db, { fetchImpl = fetch, env = process.env } = {}) {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS planner_state (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      preferences TEXT NOT NULL,
      blocks TEXT NOT NULL,
      meta TEXT NOT NULL
    );
  `);

  async function getState(userId) {
    const row = await db.get('SELECT preferences, blocks, meta FROM planner_state WHERE user_id=?', userId);
    if (!row) {
      return {
        preferences: { ...DEFAULT_PREFERENCES },
        blocks: [],
        meta: { summary: '', engine: 'none', model: '', generatedAt: null, lastInstruction: '' }
      };
    }
    return {
      preferences: normalizePreferences(JSON.parse(row.preferences)),
      blocks: JSON.parse(row.blocks),
      meta: JSON.parse(row.meta)
    };
  }

  async function saveState(userId, state) {
    await db.run(
      `INSERT INTO planner_state(user_id, preferences, blocks, meta) VALUES(?,?,?,?)
       ON CONFLICT(user_id) DO UPDATE SET preferences=excluded.preferences, blocks=excluded.blocks, meta=excluded.meta`,
      userId,
      JSON.stringify(state.preferences),
      JSON.stringify(state.blocks),
      JSON.stringify(state.meta)
    );
  }

  async function get(user) {
    const state = await getState(user.id);
    const llm = detectLlmConfig(env);
    return {
      ...state,
      llmAvailable: llm.configured,
      llmProvider: llm.provider,
      llmModel: llm.model
    };
  }

  async function updatePreferences(user, rawPrefs) {
    const nextPrefs = normalizePreferences(rawPrefs);
    return db.transaction(async () => {
      const current = await getState(user.id);
      const next = { ...current, preferences: nextPrefs };
      await saveState(user.id, next);
      return get(user);
    });
  }

  async function updateBlock(user, blockId, patch) {
    requireThat(typeof blockId === 'string' && blockId.length > 0 && blockId.length <= 128, 'Block ID is required.');
    return db.transaction(async () => {
      const current = await getState(user.id);
      const idx = current.blocks.findIndex(b => b.id === blockId);
      requireThat(idx !== -1, 'Study block not found.', 404);
      const existing = current.blocks[idx];
      const nextStatus = patch.status !== undefined ? patch.status : existing.status;
      requireThat(VALID_STATUSES.has(nextStatus), 'Invalid block status.');
      const nextLocked = patch.locked !== undefined ? Boolean(patch.locked) : existing.locked;
      const nextDate = typeof patch.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(patch.date) ? patch.date : existing.date;
      const nextTime = typeof patch.startTime === 'string' && /^\d{2}:\d{2}$/.test(patch.startTime) ? patch.startTime : existing.startTime;
      const updated = {
        ...existing,
        status: nextStatus,
        locked: nextLocked,
        date: nextDate,
        startTime: nextTime,
        endTime: addMinutesToTime(nextTime, existing.durationMinutes)
      };
      const nextBlocks = [...current.blocks];
      nextBlocks[idx] = updated;
      await saveState(user.id, { ...current, blocks: nextBlocks });
      return get(user);
    });
  }

  async function generate(user, snapshot, body = {}) {
    const instruction = typeof body.instruction === 'string' ? body.instruction.trim().slice(0, 300) : '';
    const referenceDate = typeof body.referenceDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.referenceDate)
      ? body.referenceDate
      : new Date().toISOString().slice(0, 10);
    const current = await getState(user.id);
    const preferences = body.preferences ? normalizePreferences(body.preferences) : current.preferences;
    const preserved = current.blocks.filter(b => b.locked || b.status === 'completed');

    let weakQuizTopics = [];
    try {
      const attemptRows = await db.all(
        `SELECT subject, topic, score, total FROM quiz_attempts WHERE student_id = ? ORDER BY created_at DESC LIMIT 50`,
        user.id
      );
      const grouped = new Map();
      for (const r of attemptRows) {
        const key = `${r.subject}:::${r.topic}`;
        const cur = grouped.get(key) ?? { subject: r.subject, topic: r.topic, score: 0, total: 0 };
        cur.score += Number(r.score);
        cur.total += Number(r.total);
        grouped.set(key, cur);
      }
      weakQuizTopics = Array.from(grouped.values())
        .map(g => ({ subject: g.subject, topic: g.topic, percent: g.total ? Math.round((g.score / g.total) * 100) : 0 }))
        .filter(g => g.percent < 75)
        .slice(0, 5);
    } catch {
      weakQuizTopics = [];
    }

    const context = buildPlanningContext(snapshot, preferences, preserved, instruction, referenceDate, weakQuizTopics);
    const llm = detectLlmConfig(env);

    let result;
    let engine = 'fallback';
    let model = 'deterministic-v1';
    let fallbackReason = '';

    if (llm.configured) {
      try {
        const prompt = buildPrompt(context);
        const llmResponse = await callLlm(llm, prompt, fetchImpl);
        const normalized = llmResponse.blocks
          .map(raw => normalizeBlock(raw, referenceDate))
          .filter(Boolean)
          .slice(0, 12);
        if (!normalized.length) throw new Error('LLM returned no valid study blocks.');
        result = {
          summary: typeof llmResponse.summary === 'string' && llmResponse.summary.trim()
            ? llmResponse.summary.trim().slice(0, 240)
            : `AI-generated ${normalized.length}-block plan.`,
          blocks: normalized
        };
        engine = llm.provider;
        model = llm.model;
      } catch (err) {
        fallbackReason = err instanceof Error ? err.message : 'LLM call failed';
        result = generateDeterministicPlan(context);
      }
    } else {
      result = generateDeterministicPlan(context);
    }

    const combinedBlocks = [...preserved, ...result.blocks].sort(
      (a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime)
    );

    const nextState = {
      preferences,
      blocks: combinedBlocks,
      meta: {
        summary: result.summary,
        engine,
        model,
        fallbackReason,
        generatedAt: new Date().toISOString(),
        lastInstruction: instruction
      }
    };

    await db.transaction(async () => {
      await saveState(user.id, nextState);
    });
    return get(user);
  }

  return { get, updatePreferences, updateBlock, generate };
}
