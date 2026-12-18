import { useEffect, useState } from 'react';
import {
  generateMicroQuiz,
  submitQuizAttempt,
  type GeneratedQuiz,
  type QuizMastery
} from './backend';
import { Badge, Magnet } from './ui';
import { CheckCircle2, Sparkles, X, XCircle, ArrowRight, RotateCcw } from 'lucide-react';

export function MicroQuizModal({
  subject,
  topic,
  onClose,
  onCompleted,
  notify
}: {
  subject: string;
  topic?: string;
  onClose: () => void;
  onCompleted?: (mastery: QuizMastery) => void;
  notify: (msg: string) => void;
}) {
  const [quiz, setQuiz] = useState<GeneratedQuiz | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<(number | null)[]>([]);
  const [revealed, setRevealed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ score: number; total: number; percent: number } | null>(null);

  async function loadQuiz() {
    setLoading(true);
    setError('');
    setResult(null);
    setIndex(0);
    setRevealed(false);
    try {
      const data = await generateMicroQuiz(subject, topic ?? '');
      setQuiz(data);
      setAnswers(new Array(data.questions.length).fill(null));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load adaptive quiz.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadQuiz();
  }, [subject, topic]);

  const current = quiz?.questions[index];
  const chosen = answers[index] ?? null;

  async function finishQuiz() {
    if (!quiz || submitting) return;
    const score = quiz.questions.reduce(
      (sum, q, i) => sum + (answers[i] === q.correctIndex ? 1 : 0),
      0
    );
    const total = quiz.questions.length;
    setSubmitting(true);
    try {
      const res = await submitQuizAttempt(quiz.subject, quiz.topic, score, total);
      setResult({ score, total, percent: res.percent });
      onCompleted?.(res.mastery);
      notify(`Adaptive drill saved: ${score}/${total} (${res.percent}%). Study planner updated.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not save quiz score.');
      setResult({ score, total, percent: Math.round((score / total) * 100) });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`Adaptive Practice: ${subject}`}
    >
      <div className="w-full max-w-xl rounded-2xl bg-white dark:bg-[#0d1322] border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-white/10">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <Sparkles size={16} />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                Adaptive Concept Drill · {subject}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {topic ? `Focus topic: ${topic}` : 'Targeted core concepts'}
                {quiz
                  ? ` · ${
                      quiz.engine === 'curated-bank'
                        ? 'Curated Bank'
                        : quiz.engine === 'course-materials'
                          ? 'From Course Notes'
                          : quiz.engine === 'unavailable'
                            ? 'Unavailable'
                            : `AI (${quiz.model})`
                    }`
                  : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quiz"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5">
          {loading ? (
            <div className="py-12 text-center space-y-2">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">Preparing targeted drill…</p>
              <p className="text-[11px] text-slate-400">Calibrating questions for {topic || subject}</p>
            </div>
          ) : error ? (
            <div className="py-8 text-center space-y-3">
              <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">{error}</p>
              <button
                onClick={() => void loadQuiz()}
                className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
              >
                Retry
              </button>
            </div>
          ) : quiz && quiz.available === false ? (
            <div className="py-8 text-center space-y-3">
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Question set unavailable for {quiz.subject}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
                {quiz.reason || 'No curated or AI-generated questions are available for this subject yet.'}
              </p>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
              >
                Close
              </button>
            </div>
          ) : result && quiz ? (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-100 dark:border-white/10 flex items-center justify-between gap-4">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                    DRILL COMPLETE
                  </span>
                  <h4 className="text-2xl font-bold font-mono text-slate-900 dark:text-white mt-0.5">
                    {result.score} / {result.total} ({result.percent}%)
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    {result.percent >= 75
                      ? 'Strong grasp! Mastery signal recorded.'
                      : 'Weak area flagged — your AI Study Planner will prioritize this topic.'}
                  </p>
                </div>
                <Badge tone={result.percent >= 75 ? 'green' : 'amber'}>
                  {result.percent >= 75 ? 'Mastered' : 'Needs Review'}
                </Badge>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => void loadQuiz()}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5 flex items-center gap-1.5"
                >
                  <RotateCcw size={13} />
                  <span>Practice again</span>
                </button>
                <Magnet padding={6} magnetStrength={2}>
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
                  >
                    Done
                  </button>
                </Magnet>
              </div>
            </div>
          ) : current && quiz ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <span>
                  Question {index + 1} of {quiz.questions.length}
                </span>
                <Badge tone="purple">{current.topic}</Badge>
              </div>

              <div className="h-1.5 w-full bg-slate-100 dark:bg-white/10 rounded-full overflow-hidden">
                <div
                  className="h-full bg-indigo-600 dark:bg-indigo-500 transition-all duration-300"
                  style={{ width: `${((index + 1) / quiz.questions.length) * 100}%` }}
                />
              </div>

              <p className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">
                {current.question}
              </p>

              <div className="space-y-2">
                {current.options.map((opt, optIdx) => {
                  const isSelected = chosen === optIdx;
                  const isCorrect = optIdx === current.correctIndex;
                  let style =
                    'border-slate-200 dark:border-white/10 bg-white dark:bg-[#101625] hover:border-indigo-400 text-slate-800 dark:text-slate-200';
                  if (revealed) {
                    if (isCorrect) {
                      style =
                        'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200';
                    } else if (isSelected) {
                      style = 'border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200';
                    } else {
                      style = 'border-slate-100 dark:border-white/5 opacity-60 text-slate-500';
                    }
                  } else if (isSelected) {
                    style =
                      'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-900 dark:text-indigo-200';
                  }

                  return (
                    <button
                      type="button"
                      key={optIdx}
                      disabled={revealed}
                      onClick={() => {
                        const next = [...answers];
                        next[index] = optIdx;
                        setAnswers(next);
                      }}
                      className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-xs font-medium transition-all flex items-center justify-between gap-3 ${style}`}
                    >
                      <span>{opt}</span>
                      {revealed && isCorrect && <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />}
                      {revealed && isSelected && !isCorrect && <XCircle size={15} className="text-rose-600 shrink-0" />}
                    </button>
                  );
                })}
              </div>

              {revealed && (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-100 dark:border-white/10 text-xs text-slate-700 dark:text-slate-300">
                  <strong className="block font-semibold text-slate-900 dark:text-white mb-0.5">Explanation</strong>
                  <p className="text-[11px] leading-relaxed">{current.explanation}</p>
                </div>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-white/10">
                <span className="text-[11px] text-slate-400">
                  {chosen === null ? 'Select an option to check' : revealed ? 'Explanation shown' : 'Ready to verify'}
                </span>
                {!revealed ? (
                  <button
                    type="button"
                    disabled={chosen === null}
                    onClick={() => setRevealed(true)}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold disabled:opacity-40"
                  >
                    Check answer
                  </button>
                ) : index < quiz.questions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setIndex(index + 1);
                      setRevealed(false);
                    }}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center gap-1.5"
                  >
                    <span>Next question</span>
                    <ArrowRight size={13} />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void finishQuiz()}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                  >
                    {submitting ? 'Saving…' : 'Finish & save mastery'}
                  </button>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
