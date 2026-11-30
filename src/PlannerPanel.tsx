import { useEffect, useState } from 'react';
import { dateLabel, getIsoDate } from './data';
import { Badge, Panel } from './ui';
import { CheckCircle2, Lock, Unlock, RefreshCw, Settings2, SkipForward, Sparkles, ChevronDown, ChevronUp } from 'lucide-react';

export type PlannerPreferences = {
  weekdayMinutes: number;
  weekendMinutes: number;
  preferredStartHour: number;
  blockMinutes: number;
  focusMode: 'balanced' | 'deadline_crunch' | 'exam_prep';
};

export type StudyBlock = {
  id: string;
  sourceId: string | null;
  title: string;
  subject: string;
  date: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  rationale: string;
  microSteps: string[];
  tag: string;
  status: 'planned' | 'completed' | 'skipped';
  locked: boolean;
};

export type PlannerState = {
  preferences: PlannerPreferences;
  blocks: StudyBlock[];
  meta: {
    summary: string;
    engine: string;
    model: string;
    fallbackReason?: string;
    generatedAt: string | null;
    lastInstruction: string;
  };
  llmAvailable: boolean;
  llmProvider: string;
  llmModel: string;
};

async function plannerFetch<T>(path: string, method: 'GET' | 'POST' | 'PUT' | 'PATCH' = 'GET', body?: unknown): Promise<T> {
  const res = await fetch('/api/planner' + path, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  if (res.status === 401) window.dispatchEvent(new Event('scholarly:unauthorized'));
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Planner request failed.');
  return data as T;
}

function tagTone(tag: string): 'purple' | 'blue' | 'amber' | 'neutral' {
  if (tag === 'Teacher' || tag === 'Grading') return 'purple';
  if (tag === 'Personal' || tag === 'Class') return 'blue';
  if (tag === 'Weak Topic') return 'amber';
  return 'neutral';
}

export function PlannerPanel({
  role,
  notify
}: {
  role: 'Student' | 'Teacher';
  notify: (message: string) => void;
}) {
  const [state, setState] = useState<PlannerState | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [instruction, setInstruction] = useState('');
  const [showPrefs, setShowPrefs] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const data = await plannerFetch<PlannerState>('');
        if (!cancelled) {
          setState(data);
          setInstruction(data.meta?.lastInstruction ?? '');
          setError('');
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load AI planner.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function generatePlan() {
    setGenerating(true);
    setError('');
    try {
      const next = await plannerFetch<PlannerState>('/generate', 'POST', {
        instruction: instruction.trim(),
        referenceDate: getIsoDate(0)
      });
      setState(next);
      notify(
        next.meta.engine === 'fallback'
          ? 'Smart plan updated (configure GEMINI_API_KEY or OPENAI_API_KEY for LLM planning).'
          : `AI plan generated via ${next.meta.engine} (${next.meta.model}).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate plan.');
    } finally {
      setGenerating(false);
    }
  }

  async function updateBlock(blockId: string, patch: Partial<Pick<StudyBlock, 'status' | 'locked'>>) {
    try {
      const next = await plannerFetch<PlannerState>(`/blocks/${encodeURIComponent(blockId)}`, 'PATCH', patch);
      setState(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update block.');
    }
  }

  async function savePreferences(prefs: PlannerPreferences) {
    try {
      const next = await plannerFetch<PlannerState>('/preferences', 'PUT', prefs);
      setState(next);
      notify('Planner preferences saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save preferences.');
    }
  }

  const engineBadge = !state
    ? null
    : state.meta.engine === 'gemini' || state.meta.engine === 'openai'
      ? `${state.meta.engine.toUpperCase()} · ${state.meta.model}`
      : state.llmAvailable
        ? `Ready (${state.llmProvider})`
        : 'Smart Fallback';

  return (
    <Panel
      title={role === 'Teacher' ? 'AI Suggested Planner' : 'AI Study Planner'}
      subtitle={
        role === 'Teacher'
          ? 'LLM-assisted grading, lesson prep, and student intervention schedule.'
          : 'LLM-assisted study blocks tailored to your deadlines, grades, and daily capacity.'
      }
      action={
        <div className="flex items-center gap-2">
          {engineBadge && (
            <Badge tone={state?.meta.engine === 'gemini' || state?.meta.engine === 'openai' ? 'purple' : 'neutral'}>
              <Sparkles size={12} className="inline mr-1" />
              {engineBadge}
            </Badge>
          )}
          <button
            type="button"
            onClick={() => setShowPrefs(v => !v)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/10 px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5"
          >
            <Settings2 size={13} />
            Preferences
          </button>
        </div>
      }
    >
      <div className="space-y-4 mt-2">
        {/* Prompt / Generate Bar */}
        <form
          onSubmit={e => {
            e.preventDefault();
            void generatePlan();
          }}
          className="flex flex-col sm:flex-row gap-2"
        >
          <input
            type="text"
            value={instruction}
            onChange={e => setInstruction(e.target.value)}
            placeholder={
              role === 'Teacher'
                ? 'Optional instruction (e.g. "Focus on grading this afternoon")'
                : 'Optional instruction (e.g. "Only 1 hr tonight, prioritize Data Structures")'
            }
            className="flex-1 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0c111d] px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
          />
          <button
            type="submit"
            disabled={generating || loading}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 px-4 py-2 text-xs font-semibold text-white transition-colors shrink-0"
          >
            <RefreshCw size={13} className={generating ? 'animate-spin' : ''} />
            {generating ? 'Planning…' : state?.blocks.length ? 'Replan with AI' : 'Generate AI Plan'}
          </button>
        </form>

        {/* Preferences Drawer */}
        {showPrefs && state && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-[#0c111d]">
            <label className="text-[11px] text-slate-600 dark:text-slate-300 space-y-1">
              <span className="block font-medium">Weekday mins/day</span>
              <input
                type="number"
                min={30}
                max={600}
                step={15}
                value={state.preferences.weekdayMinutes}
                onChange={e =>
                  void savePreferences({ ...state.preferences, weekdayMinutes: Number(e.target.value) || 120 })
                }
                className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] px-2.5 py-1.5 text-xs"
              />
            </label>
            <label className="text-[11px] text-slate-600 dark:text-slate-300 space-y-1">
              <span className="block font-medium">Weekend mins/day</span>
              <input
                type="number"
                min={30}
                max={720}
                step={15}
                value={state.preferences.weekendMinutes}
                onChange={e =>
                  void savePreferences({ ...state.preferences, weekendMinutes: Number(e.target.value) || 240 })
                }
                className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] px-2.5 py-1.5 text-xs"
              />
            </label>
            <label className="text-[11px] text-slate-600 dark:text-slate-300 space-y-1">
              <span className="block font-medium">Block length (mins)</span>
              <select
                value={state.preferences.blockMinutes}
                onChange={e => void savePreferences({ ...state.preferences, blockMinutes: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] px-2.5 py-1.5 text-xs"
              >
                <option value={25}>25m (Pomodoro)</option>
                <option value={45}>45m (Standard)</option>
                <option value={60}>60m (Deep work)</option>
                <option value={90}>90m (Extended)</option>
              </select>
            </label>
            <label className="text-[11px] text-slate-600 dark:text-slate-300 space-y-1">
              <span className="block font-medium">Focus mode</span>
              <select
                value={state.preferences.focusMode}
                onChange={e =>
                  void savePreferences({
                    ...state.preferences,
                    focusMode: e.target.value as PlannerPreferences['focusMode']
                  })
                }
                className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] px-2.5 py-1.5 text-xs"
              >
                <option value="balanced">Balanced</option>
                <option value="deadline_crunch">Deadline crunch</option>
                <option value="exam_prep">Exam prep</option>
              </select>
            </label>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        {state?.meta?.summary && (
          <p className="text-xs text-slate-600 dark:text-slate-300 bg-indigo-50/60 dark:bg-indigo-500/10 border border-indigo-100 dark:border-indigo-500/20 rounded-xl px-3.5 py-2.5">
            {state.meta.summary}
            {state.meta.fallbackReason ? ` (Fallback used: ${state.meta.fallbackReason})` : ''}
          </p>
        )}

        {/* Blocks List */}
        {loading ? (
          <div className="text-xs text-slate-400 py-6 text-center">Loading planner…</div>
        ) : !state?.blocks.length ? (
          <div className="rounded-xl border border-dashed border-slate-200 dark:border-white/10 p-6 text-center space-y-2">
            <p className="text-xs font-medium text-slate-700 dark:text-slate-200">No study blocks generated yet.</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Click <strong>Generate AI Plan</strong> above to build a schedule from your open deadlines and academic signals.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {state.blocks.map(block => {
              const expanded = expandedId === block.id;
              const isDone = block.status === 'completed';
              const isSkipped = block.status === 'skipped';
              return (
                <div
                  key={block.id}
                  className={`rounded-xl border p-3.5 transition-colors ${
                    isDone
                      ? 'border-emerald-200/70 dark:border-emerald-500/20 bg-emerald-50/40 dark:bg-emerald-500/5 opacity-80'
                      : isSkipped
                        ? 'border-slate-200/60 dark:border-white/5 bg-slate-50/30 dark:bg-[#0c111d]/50 opacity-60'
                        : 'border-slate-100 dark:border-white/10 bg-slate-50/50 dark:bg-[#0c111d]'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400 font-semibold">
                          {dateLabel(block.date)} · {block.startTime}–{block.endTime} ({block.durationMinutes}m)
                        </span>
                        <Badge tone={tagTone(block.tag)}>{block.tag}</Badge>
                        {block.locked && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-400">
                            <Lock size={10} /> Pinned
                          </span>
                        )}
                      </div>
                      <strong
                        className={`text-xs font-semibold block ${
                          isDone ? 'line-through text-slate-400 dark:text-slate-500' : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {block.title}
                      </strong>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">{block.rationale}</p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        title={isDone ? 'Mark planned' : 'Mark completed'}
                        onClick={() => void updateBlock(block.id, { status: isDone ? 'planned' : 'completed' })}
                        className={`p-1.5 rounded-lg border text-xs transition-colors ${
                          isDone
                            ? 'border-emerald-300 bg-emerald-100 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/20 dark:text-emerald-300'
                            : 'border-slate-200 dark:border-white/10 text-slate-500 hover:text-emerald-600'
                        }`}
                      >
                        <CheckCircle2 size={14} />
                      </button>
                      <button
                        type="button"
                        title={block.locked ? 'Unpin block' : 'Pin block (keep on replan)'}
                        onClick={() => void updateBlock(block.id, { locked: !block.locked })}
                        className={`p-1.5 rounded-lg border text-xs transition-colors ${
                          block.locked
                            ? 'border-amber-300 bg-amber-100 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/20 dark:text-amber-300'
                            : 'border-slate-200 dark:border-white/10 text-slate-500 hover:text-amber-600'
                        }`}
                      >
                        {block.locked ? <Lock size={14} /> : <Unlock size={14} />}
                      </button>
                      <button
                        type="button"
                        title={isSkipped ? 'Restore block' : 'Skip block'}
                        onClick={() => void updateBlock(block.id, { status: isSkipped ? 'planned' : 'skipped' })}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-slate-500 hover:text-slate-800 dark:hover:text-white"
                      >
                        <SkipForward size={14} />
                      </button>
                      <button
                        type="button"
                        title="Show micro-steps"
                        onClick={() => setExpandedId(expanded ? null : block.id)}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-slate-500 hover:text-slate-800 dark:hover:text-white"
                      >
                        {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                      </button>
                    </div>
                  </div>

                  {expanded && block.microSteps.length > 0 && (
                    <ul className="mt-2.5 pt-2.5 border-t border-slate-200/70 dark:border-white/10 space-y-1 text-[11px] text-slate-600 dark:text-slate-300 list-disc list-inside">
                      {block.microSteps.map((step, idx) => (
                        <li key={idx}>{step}</li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Panel>
  );
}
