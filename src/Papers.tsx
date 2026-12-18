import { useEffect, useState } from 'react';
import { type Paper, questions, subjects } from './data';
import { type SubjectRecord } from './academic-data';
import {
  arrayBufferToBase64,
  downloadPaperFile,
  fetchPaperReview,
  fetchQuizMastery,
  savePaperReview,
  updatePaperRelease,
  uploadPaper,
  type QuizMastery,
  type TeacherCourse
} from './backend';
import { Badge, Heading, Panel, Select, Magnet } from './ui';
import { MicroQuizModal } from './MicroQuizModal';
import {
  History,
  Eye,
  Download,
  FileText,
  Lock,
  ArrowRight,
  CloudUpload,
  ChevronDown,
  Sparkles
} from 'lucide-react';

type Notify = (s: string) => void;

async function openPaper(paper: Paper, download: boolean, notify: Notify) {
  if (!paper.released || !paper.completed) {
    notify('This test paper is locked until your teacher releases it.');
    return;
  }
  await downloadPaperFile(paper.id, paper.file || `${paper.subject}.pdf`, download);
}

export function PaperLibrary({
  papers,
  review,
  notify,
  availableSubjects,
  studentSubjects = []
}: {
  papers: Paper[];
  review: (id: string) => void;
  notify: Notify;
  availableSubjects?: string[];
  studentSubjects?: SubjectRecord[];
}) {
  const allSubjects = Array.from(
    new Set([...(availableSubjects?.length ? availableSubjects : subjects), ...papers.map(p => p.subject)])
  ).filter(Boolean);
  const [tab, setTab] = useState('All papers');
  const [subject, setSubject] = useState('All subjects');
  const [year, setYear] = useState('All years');
  const [history, setHistory] = useState(false);
  const [openReview, setOpenReview] = useState<string | null>(allSubjects[0] ?? null);
  const [quizTarget, setQuizTarget] = useState<{ subject: string; topic: string } | null>(null);
  const [mastery, setMastery] = useState<QuizMastery | null>(null);

  useEffect(() => {
    let active = true;
    void fetchQuizMastery()
      .then(data => {
        if (active) setMastery(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const visible = papers.filter(
    p => (subject === 'All subjects' || p.subject === subject) && (year === 'All years' || p.year === year)
  );
  const archive = visible.filter(p => p.type === 'Previous year');
  const recent = visible.filter(p => p.type === 'Recent test' && (p.id !== 'ds3' || p.released));

  const open = (paper: Paper, download: boolean) =>
    void openPaper(paper, download, notify).catch(err =>
      notify(err instanceof Error ? err.message : 'Could not open the stored PDF.')
    );

  return (
    <div className="space-y-6">
      <Heading
        eyebrow="QUESTION PAPERS"
        title="Practice with purpose."
        subtitle="Past papers, recent tests and insights that tell you where to focus."
        action={
          <Magnet padding={10} magnetStrength={2}>
            <button
              onClick={() => setHistory(!history)}
              className="px-4 py-2 rounded-xl bg-white dark:bg-[#101625] border border-slate-200/80 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5 text-xs font-semibold text-slate-700 dark:text-slate-300 shadow-2xs transition-all flex items-center gap-1.5"
            >
              <History size={14} className="text-indigo-600 dark:text-indigo-400" />
              <span>My practice history</span>
            </button>
          </Magnet>
        }
      />

      {history && (
        <Panel title="My practice history" subtitle="Recent adaptive drills and released papers.">
          {mastery && mastery.recentAttempts.length > 0 ? (
            <div className="space-y-2">
              {mastery.recentAttempts.slice(0, 4).map((a, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-[#0c111d] border border-slate-100 dark:border-white/10"
                >
                  <div>
                    <strong className="block text-xs font-semibold text-slate-900 dark:text-white">
                      {a.subject} · {a.topic}
                    </strong>
                    <small className="block text-[11px] text-slate-500 dark:text-slate-400">
                      {new Date(a.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}
                    </small>
                  </div>
                  <Badge tone={a.percent >= 75 ? 'green' : 'amber'}>
                    {a.score} / {a.total} ({a.percent}%)
                  </Badge>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400 dark:text-slate-500 py-3 text-center">
              No practice drills recorded yet. Launch an adaptive drill in Subject review to start tracking.
            </p>
          )}
        </Panel>
      )}

      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 p-2 bg-slate-100/60 dark:bg-white/5 rounded-2xl border border-slate-200/60 dark:border-white/10">
        <div className="inline-flex items-center bg-white dark:bg-[#101625] p-1 rounded-xl border border-slate-200/70 dark:border-white/10 shadow-2xs">
          {['All papers', 'Previous year', 'Recent tests'].map(t => (
            <button
              key={t}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                tab === t
                  ? 'bg-indigo-600 text-white font-semibold shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
              onClick={() => setTab(t)}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <Select label="Paper subject" value={subject} onChange={setSubject} options={['All subjects', ...allSubjects]} />
          <Select
            label="Paper year"
            value={year}
            onChange={setYear}
            options={['All years', ...new Set(papers.map(p => p.year))]}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Stack (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          {tab !== 'Recent tests' && (
            <Panel
              title="Previous Year Question Papers"
              subtitle={'Browse archive · ' + archive.length + ' papers available'}
              action={
                <button
                  className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                  onClick={() => setTab('Previous year')}
                >
                  View archive →
                </button>
              }
            >
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>SUBJECT / PAPER</th>
                      <th>YEAR</th>
                      <th>DETAILS</th>
                      <th>ACTIONS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {archive.map(p => (
                      <tr key={p.id}>
                        <td className="text-xs font-semibold text-slate-900 dark:text-white">{p.subject}</td>
                        <td className="text-xs font-mono text-slate-600 dark:text-slate-400">{p.year}</td>
                        <td className="text-xs text-slate-500 dark:text-slate-400">End semester · 100 marks</td>
                        <td>
                          <div className="flex items-center gap-2">
                            <button
                              className="p-1.5 text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-white/10 rounded-lg transition-colors"
                              aria-label={'View ' + p.subject + ' ' + p.year}
                              onClick={() => open(p, false)}
                            >
                              <Eye size={15} />
                            </button>
                            <button
                              className="p-1.5 text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-white/10 rounded-lg transition-colors"
                              aria-label={'Download ' + p.subject + ' ' + p.year}
                              onClick={() => open(p, true)}
                            >
                              <Download size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          )}

          {tab !== 'Previous year' && (
            <Panel title="Recent Question Papers" subtitle="Test papers unlock once your teacher marks the test complete.">
              <div className="space-y-3">
                {recent.map(p => {
                  const unlocked = p.released && p.completed;
                  return (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-100 dark:border-white/10 bg-slate-50/50 dark:bg-[#101625]"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                            unlocked
                              ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400'
                              : 'bg-slate-200/70 dark:bg-white/10 text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {unlocked ? <FileText size={16} /> : <Lock size={15} />}
                        </span>
                        <div className="min-w-0">
                          <strong className="block text-xs font-semibold text-slate-900 dark:text-white truncate">{p.subject}</strong>
                          <small className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {p.title} · {p.id === 'ds2' ? '12 Feb' : p.id === 'db2' ? '10 Feb' : p.id === 'os3' ? '20 Feb' : ''}{' '}
                            {p.year}
                          </small>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <Badge tone={unlocked ? 'green' : 'neutral'}>{unlocked ? 'Unlocked' : 'Locked'}</Badge>
                        {unlocked ? (
                          <button
                            className="px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-semibold text-xs hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors"
                            onClick={() => review(p.id)}
                          >
                            Score paper →
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400 dark:text-slate-500 font-medium">Test incomplete</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Panel>
          )}
        </div>

        {/* Right Stack: Topic Analysis (5 cols) */}
        <div className="lg:col-span-5">
          <Panel
            title="Subject review"
            subtitle={subject === 'All subjects' ? 'Live performance & adaptive practice per subject' : `${subject} · Performance & drill summary`}
          >
            <div className="space-y-1">
              {allSubjects
                .filter(s => subject === 'All subjects' || s === subject)
                .map(s => {
                  const rec = studentSubjects.find(row => row.subject === s);
                  const subjMastery = mastery?.bySubject[s];
                  const subjPapers = papers.filter(p => p.subject === s && p.released && p.completed);
                  const perf =
                    rec?.percent !== null && rec?.percent !== undefined
                      ? Math.round(rec.percent)
                      : subjMastery?.masteryPercent ?? null;
                  const weakTopics = subjMastery?.weakTopics ?? [];
                  const content = {
                    performance: perf ?? 0,
                    hasPerformance: perf !== null,
                    weak: weakTopics.length ? weakTopics.join(', ') : rec && rec.maximum > 0 ? 'On track' : 'No drills yet',
                    minutes: weakTopics.length ? weakTopics.length * 15 : 20,
                    topics: weakTopics.length
                      ? weakTopics.map(t => ({
                          name: t,
                          percent: subjMastery?.masteryPercent,
                          change: 'Needs review',
                          note: `From your adaptive drill attempts (${subjMastery?.attempts ?? 0} attempts).`
                        }))
                      : [
                          {
                            name: `${s} core concepts`,
                            percent: subjMastery?.masteryPercent,
                            change: subjMastery ? `${subjMastery.masteryPercent}% mastery` : 'Practice',
                            note:
                              rec && rec.maximum > 0
                                ? `Published marks: ${rec.total} / ${rec.maximum} (${Math.round(rec.percent ?? 0)}%)`
                                : `${subjPapers.length} released paper(s) available for practice.`
                          }
                        ],
                    plan: weakTopics.length
                      ? `Focus on ${weakTopics.join(' and ')} with a targeted adaptive drill.`
                      : `Run an adaptive drill in ${s} or review released question papers to build mastery.`
                  };
                  const isOpen = subject !== 'All subjects' ? true : openReview === s;
                  const initials = s.split(' ').slice(0, 2).map((w: string) => w[0]).join('').toUpperCase();
                  return (
                    <div key={s} className="rounded-xl border border-slate-100 dark:border-white/10 overflow-hidden">
                      {/* Accordion header — always visible */}
                      <button
                        className={`w-full flex items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors ${
                          isOpen
                            ? 'bg-indigo-50/80 dark:bg-indigo-950/40'
                            : 'bg-white dark:bg-[#101625] hover:bg-slate-50 dark:hover:bg-white/5'
                        }`}
                        onClick={() => {
                          if (subject === 'All subjects') setOpenReview(isOpen ? null : s);
                        }}
                        aria-expanded={isOpen}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-7 h-7 rounded-lg bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 font-bold text-[10px] flex items-center justify-center shrink-0">
                            {initials}
                          </span>
                          <div className="min-w-0">
                            <strong className="block text-xs font-semibold text-slate-900 dark:text-white truncate">{s}</strong>
                            <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                              {content.hasPerformance ? `Performance: ${content.performance}%` : 'No scores recorded yet'}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <div className="w-16 h-1.5 bg-slate-200 dark:bg-white/10 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${content.performance < 65 ? 'bg-rose-500' : 'bg-indigo-500'}`}
                              style={{ width: `${content.performance}%` }}
                            />
                          </div>
                          {subject === 'All subjects' && (
                            <ChevronDown
                              size={14}
                              className={`text-slate-400 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
                            />
                          )}
                        </div>
                      </button>

                      {/* Expanded body */}
                      {isOpen && (
                        <div className="px-3.5 pb-4 pt-3 bg-white dark:bg-[#101625] border-t border-slate-100 dark:border-white/10 space-y-4">
                          {/* Stats row */}
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                              <span>{weakTopics.length ? 'Weak topics' : 'Focus'}</span>
                              <strong className="text-slate-900 dark:text-white font-semibold">{content.weak}</strong>
                            </div>
                            <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                              <span>Recommended review</span>
                              <strong className="text-slate-900 dark:text-white font-semibold">{content.minutes} min</strong>
                            </div>
                          </div>

                          {/* Topics */}
                          <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-white/10">
                            {content.topics.map((topic: { name: string; change: string; percent?: number; note: string }) => (
                              <div key={topic.name} className="space-y-1">
                                <div className="flex items-center justify-between text-xs">
                                  <strong className="font-semibold text-slate-900 dark:text-white">{topic.name}</strong>
                                  <span className={`text-[11px] font-semibold ${weakTopics.length ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400 dark:text-slate-500'}`}>
                                    {topic.change}
                                  </span>
                                </div>
                                {topic.percent !== undefined && (
                                  <div className="h-1.5 w-full bg-slate-200 dark:bg-white/10 rounded-full overflow-hidden">
                                    <div
                                      className={`h-full rounded-full ${topic.percent < 50 ? 'bg-rose-500 dark:bg-rose-400' : 'bg-indigo-600 dark:bg-indigo-500'}`}
                                      style={{ width: `${topic.percent}%` }}
                                    />
                                  </div>
                                )}
                                <p className="text-[10px] text-slate-400 dark:text-slate-500">{topic.note}</p>
                              </div>
                            ))}
                          </div>

                          {/* Plan */}
                          <div className="p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/50">
                            <strong className="block text-xs font-bold text-indigo-900 dark:text-indigo-200">Targeted review plan</strong>
                            <p className="text-[11px] text-indigo-800/80 dark:text-indigo-300/80 mt-0.5">{content.plan}</p>
                          </div>

                          {/* CTA */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <Magnet padding={6} magnetStrength={2}>
                              <button
                                className="w-full py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-xl shadow-xs transition-all flex items-center justify-center gap-1.5"
                                onClick={() => {
                                  const paper = papers.find(
                                    p => p.subject === s && p.type === 'Recent test' && p.released && p.completed
                                  );
                                  if (paper) review(paper.id);
                                  else notify('No released assessment with question-level scores is available for ' + s + '.');
                                }}
                              >
                                <span>Review {s.split(' ')[0]}</span>
                                <ArrowRight size={13} />
                              </button>
                            </Magnet>
                            <button
                              type="button"
                              onClick={() => setQuizTarget({ subject: s, topic: content.topics[0]?.name ?? '' })}
                              className="w-full py-2 rounded-xl border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/70 dark:bg-indigo-950/30 hover:bg-indigo-100/80 dark:hover:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 text-xs font-semibold transition-all flex items-center justify-center gap-1.5"
                            >
                              <Sparkles size={13} />
                              <span>
                                Adaptive drill
                                {mastery?.bySubject[s] ? ` (${mastery.bySubject[s].masteryPercent}%)` : ''}
                              </span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          </Panel>
        </div>
      </div>

      {quizTarget && (
        <MicroQuizModal
          subject={quizTarget.subject}
          topic={quizTarget.topic}
          onClose={() => setQuizTarget(null)}
          onCompleted={nextMastery => setMastery(nextMastery)}
          notify={notify}
        />
      )}
    </div>
  );
}

export function PaperReview({ paper, back, notify }: { paper: Paper; back: () => void; notify: Notify }) {
  const isDS = paper.subject === subjects[0];
  const questionSet = isDS
    ? questions
    : [
        { topic: 'Relational models', description: 'Explain keys and relationships.', max: 10, score: 10 },
        { topic: 'Normalization', description: 'Normalize a relation to 3NF.', max: 15, score: 15 },
        { topic: 'SQL subqueries', description: 'Write and optimize nested queries.', max: 20, score: 14 },
        { topic: 'Transactions', description: 'Explain the ACID properties.', max: 5, score: 5 }
      ];

  const [scores, setScores] = useState<(number | '')[]>(() => questionSet.map(q => q.score));
  const [savingReview, setSavingReview] = useState(false);
  const [drillTopic, setDrillTopic] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void fetchPaperReview(paper.id)
      .then(res => {
        if (active && res.scores && res.scores.length === questionSet.length) {
          setScores(res.scores);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [paper.id, questionSet.length]);

  const total = scores.reduce<number>((sum, n) => sum + Number(n), 0);
  const max = questionSet.reduce((n, q) => n + q.max, 0);
  const weakest = [...questionSet]
    .map((q, i) => ({ ...q, score: Number(scores[i]) }))
    .sort((a, b) => a.score / a.max - b.score / b.max)[0];

  return (
    <div className="space-y-6">
      <button
        className="px-3 py-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 rounded-xl transition-colors inline-flex items-center gap-1"
        onClick={back}
      >
        <span>← Back to Question Papers</span>
      </button>

      <Heading
        eyebrow={paper.subject + ' · ' + paper.title}
        title="Review your paper one question at a time."
        subtitle="Turn lost marks into a focused plan."
        action={
          <Magnet padding={10} magnetStrength={2}>
            <button
              className="px-4 py-2 rounded-xl bg-white dark:bg-[#101625] border border-slate-200/80 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5 text-xs font-semibold text-slate-700 dark:text-slate-300 shadow-2xs transition-all"
              onClick={() => void openPaper(paper, false, notify).catch(() => notify('Could not open the PDF.'))}
            >
              View question paper
            </button>
          </Magnet>
        }
      />

      <Panel>
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 block mb-1">
              YOUR TOTAL SCORE
            </span>
            <strong className="text-3xl font-bold text-slate-900 dark:text-white font-mono tracking-tight block">
              {total} / {max}
            </strong>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">12 Feb 2026 · Semester 4 · CS 2A</p>
          </div>
          <div className="text-right">
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">Dr. Maya Chen · {questionSet.length} questions · 90 minutes</p>
            <Badge tone="green">Unlocked · Test completed</Badge>
          </div>
        </div>
      </Panel>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7">
          <Panel title="Question-level scores" subtitle="Enter earned marks to update your personal topic analysis.">
            <form
              onSubmit={async e => {
                e.preventDefault();
                if (scores.some(x => x === '') || savingReview) return;
                setSavingReview(true);
                try {
                  const res = await savePaperReview(paper.id, scores.map(Number));
                  setScores(res.scores);
                  notify('Question scores saved to your workspace. Official marks are unchanged.');
                } catch (err) {
                  notify(err instanceof Error ? err.message : 'Could not save review scores.');
                } finally {
                  setSavingReview(false);
                }
              }}
              className="space-y-4"
            >
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>QUESTION / TOPIC</th>
                      <th>EARNED</th>
                      <th>OUT OF</th>
                      <th>PERFORMANCE</th>
                    </tr>
                  </thead>
                  <tbody>
                    {questionSet.map((q, i) => {
                      const percent = (Number(scores[i]) / q.max) * 100;
                      return (
                        <tr key={q.topic}>
                          <td>
                            <strong className="block text-xs font-semibold text-slate-900 dark:text-white">
                              Q{i + 1} · {q.topic}
                            </strong>
                            <small className="text-slate-500 dark:text-slate-400">{q.description}</small>
                          </td>
                          <td>
                            <input
                              type="number"
                              required
                              min={0}
                              max={q.max}
                              step={1}
                              aria-label={'Earned marks for ' + q.topic}
                              value={scores[i]}
                              onChange={e =>
                                setScores(
                                  scores.map((n, j) =>
                                    j === i
                                      ? e.target.value === ''
                                        ? ''
                                        : Math.min(q.max, Math.max(0, Number(e.target.value)))
                                      : n
                                  )
                                )
                              }
                              className="w-16 px-2 py-1 text-xs font-mono font-bold"
                            />
                          </td>
                          <td className="text-xs font-mono text-slate-600 dark:text-slate-400">{q.max}</td>
                          <td>
                            <Badge tone={percent >= 80 ? 'green' : percent < 50 ? 'red' : 'amber'}>
                              {percent >= 80 ? 'Strong' : percent < 50 ? 'Needs focus' : percent < 70 ? 'Review' : 'Developing'}
                            </Badge>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-between pt-4 border-t border-slate-100 dark:border-white/10 flex-wrap gap-3">
                <div>
                  <strong className="text-xs font-bold text-slate-900 dark:text-white block">
                    Total: {total} / {max} · {Math.round((total / max) * 100)}%
                  </strong>
                  <small className="text-[11px] text-slate-400 dark:text-slate-500">Personal review only. Official marks won’t change.</small>
                </div>
                <Magnet padding={8} magnetStrength={2}>
                  <button className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs transition-colors">
                    Save scores
                  </button>
                </Magnet>
              </div>
            </form>
          </Panel>
        </div>

        <div className="lg:col-span-5 space-y-6">
          <Panel title="Where to focus next" subtitle="LIVE TOPIC ANALYSIS">
            <div className="space-y-4">
              {questionSet
                .map((q, i) => ({ ...q, score: Number(scores[i]) }))
                .sort((a, b) => a.score / a.max - b.score / b.max)
                .slice(0, 3)
                .map(q => (
                  <div key={q.topic} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <strong className="font-semibold text-slate-900 dark:text-white">{q.topic}</strong>
                      <strong className="font-mono text-indigo-600 dark:text-indigo-400">{Math.round((q.score / q.max) * 100)}%</strong>
                    </div>
                    <div className="h-1.5 w-full bg-slate-200 dark:bg-white/10 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-indigo-600 dark:bg-indigo-500 rounded-full transition-all duration-300"
                        style={{ width: `${(q.score / q.max) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
            </div>

            <div className="mt-5 p-3.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/50 text-xs text-indigo-900 dark:text-indigo-200 space-y-2.5">
              <div>
                <strong className="block font-bold">A focused 30-minute plan</strong>
                <p className="mt-0.5 text-indigo-800/80 dark:text-indigo-300/80">
                  Review {weakest?.topic ?? 'the weakest topic'} for 15 minutes, then test your recall with a quick drill.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrillTopic(weakest?.topic ?? '')}
                className="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
              >
                <Sparkles size={13} />
                <span>Practice weak topic: {weakest?.topic ?? paper.subject}</span>
              </button>
            </div>
          </Panel>
        </div>
      </div>

      {drillTopic !== null && (
        <MicroQuizModal
          subject={paper.subject}
          topic={drillTopic}
          onClose={() => setDrillTopic(null)}
          notify={notify}
        />
      )}
    </div>
  );
}

export function PaperUpload({
  papers,
  setPapers,
  notify,
  classes = ['CS 2A'],
  courses = []
}: {
  papers: Paper[];
  setPapers: (p: Paper[]) => void;
  notify: Notify;
  classes?: string[];
  courses?: TeacherCourse[];
}) {
  const normCls = (v?: string) => (v || 'CS2A').replace(/\s+/g, '').toUpperCase();
  const availableClasses: string[] = [];
  const seenCls = new Set<string>();
  for (const raw of [...courses.map(c => c.className), ...classes, ...papers.map(p => p.className || 'CS 2A')]) {
    const clean = (raw || '').trim();
    if (!clean) continue;
    const key = normCls(clean);
    if (!seenCls.has(key)) {
      seenCls.add(key);
      availableClasses.push(clean);
    }
  }
  if (!availableClasses.length) availableClasses.push('CS 2A');

  const teacherCoursesSubjects = courses.map(c => c.subject).filter(Boolean);
  const allSubjects = Array.from(
    new Set([...(teacherCoursesSubjects.length ? teacherCoursesSubjects : subjects), ...papers.map(p => p.subject)])
  ).filter(Boolean);

  const [type, setType] = useState<Paper['type']>('Recent test');
  const [className, setClassName] = useState(availableClasses[0]);
  const subjectsForClass = Array.from(
    new Set(courses.filter(c => normCls(c.className) === normCls(className)).map(c => c.subject).filter(Boolean))
  );
  const uploadSubjectOptions = subjectsForClass.length
    ? subjectsForClass
    : teacherCoursesSubjects.length
      ? Array.from(new Set(teacherCoursesSubjects))
      : subjects;
  const [subject, setSubject] = useState(uploadSubjectOptions[0] || subjects[0]);

  useEffect(() => {
    if (uploadSubjectOptions.length && !uploadSubjectOptions.includes(subject)) {
      setSubject(uploadSubjectOptions[0]);
    }
  }, [className, uploadSubjectOptions.join(','), subject]);
  const [year, setYear] = useState('2026');
  const [title, setTitle] = useState('Unit Test 3');
  const [file, setFile] = useState<File | null>(null);
  const [completed, setCompleted] = useState(true);
  const [released, setReleased] = useState(false);
  const [filter, setFilter] = useState('All subjects');
  const [classFilter, setClassFilter] = useState('All classes');
  const [busy, setBusy] = useState(false);

  const acceptFile = (candidate: File | undefined) => {
    if (!candidate) return;
    if (candidate.type !== 'application/pdf' && !candidate.name.toLowerCase().endsWith('.pdf')) {
      notify('Choose a PDF document.');
      return;
    }
    if (candidate.size > 8 * 1024 * 1024) {
      notify('Choose a PDF smaller than 8 MB.');
      return;
    }
    setFile(candidate);
  };

  async function save(draft = false) {
    if (!file) {
      notify('Choose a PDF before saving.');
      return;
    }
    if (!title.trim()) {
      notify('Enter a test name.');
      return;
    }
    setBusy(true);
    try {
      const signature = await file.slice(0, 5).text();
      if (signature !== '%PDF-') {
        notify('This file does not contain a valid PDF header.');
        return;
      }
      const buffer = await file.arrayBuffer();
      const contentBase64 = arrayBufferToBase64(buffer);
      const created = await uploadPaper({
        title: title.trim(),
        subject,
        className,
        year,
        type,
        completed: type === 'Previous year' || completed,
        released: !draft && (type === 'Previous year' || (completed && released)),
        fileName: file.name,
        contentBase64
      });
      setPapers([created, ...papers]);
      setFile(null);
      notify(draft ? 'Paper saved as locked draft on server.' : 'Paper uploaded and synced to server.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'The PDF could not be uploaded.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <Heading
        eyebrow="QUESTION PAPER UPLOADS"
        title="Build a better practice library."
        subtitle="Upload past papers and control exactly when recent tests become available."
        action={
          <Magnet padding={10} magnetStrength={2}>
            <button
              className="px-4 py-2 rounded-xl bg-white dark:bg-[#101625] border border-slate-200/80 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5 text-xs font-semibold text-slate-700 dark:text-slate-300 shadow-2xs transition-all"
              onClick={() =>
                notify('Upload a PDF up to 20 MB. Recent tests require completion and release before students can access them.')
              }
            >
              Upload guidelines
            </button>
          </Magnet>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Upload Form (7 cols) */}
        <div className="lg:col-span-7">
          <Panel title="Upload question paper" subtitle="PDF files only · Maximum size 8 MB">
            <form
              onSubmit={e => {
                e.preventDefault();
                void save();
              }}
              className="space-y-4"
            >
              <div className="inline-flex items-center bg-slate-100 dark:bg-white/10 p-1 rounded-xl">
                {(['Previous year', 'Recent test'] as const).map(t => (
                  <button
                    type="button"
                    key={t}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                      type === t
                        ? 'bg-white dark:bg-[#101625] text-slate-900 dark:text-white font-semibold shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                    onClick={() => setType(t)}
                  >
                    {t}
                  </button>
                ))}
              </div>

              {/* Drag and Drop Zone */}
              <label
                className="flex flex-col items-center justify-center p-8 border-2 border-dashed border-indigo-200 dark:border-indigo-500/30 hover:border-indigo-400 dark:hover:border-indigo-400 bg-slate-50/70 dark:bg-white/5 hover:bg-indigo-50/30 dark:hover:bg-indigo-950/20 rounded-2xl cursor-pointer transition-colors text-center"
                onDragOver={e => e.preventDefault()}
                onDrop={e => {
                  e.preventDefault();
                  acceptFile(e.dataTransfer.files[0]);
                }}
              >
                <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-3 shadow-xs">
                  <CloudUpload size={24} />
                </div>
                <strong className="block text-xs font-bold text-slate-900 dark:text-white">
                  {file ? file.name : 'Drop your paper here, or browse files'}
                </strong>
                <small className="block text-[11px] text-slate-400 dark:text-slate-500 mt-1">Keep filenames clear and student-friendly.</small>
                <input
                  aria-label="Upload PDF"
                  type="file"
                  accept="application/pdf,.pdf"
                  className="hidden"
                  onChange={e => acceptFile(e.target.files?.[0])}
                />
              </label>

              {file && (
                <div className="flex items-center justify-between p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300">
                  <span className="font-medium">
                    {file.name} ({(file.size / 1024 / 1024).toFixed(2)} MB)
                  </span>
                  <button
                    type="button"
                    onClick={() => setFile(null)}
                    className="text-rose-600 dark:text-rose-400 font-bold hover:underline"
                  >
                    Remove
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Class *</label>
                  <Select
                    label="Class section"
                    value={className}
                    onChange={nextCls => {
                      setClassName(nextCls);
                      const nextSubjs = courses
                        .filter(c => normCls(c.className) === normCls(nextCls))
                        .map(c => c.subject)
                        .filter(Boolean);
                      if (nextSubjs.length && !nextSubjs.includes(subject)) setSubject(nextSubjs[0]);
                    }}
                    options={availableClasses}
                    className="w-full text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Subject *</label>
                  <Select
                    label="Upload subject"
                    value={uploadSubjectOptions.includes(subject) ? subject : uploadSubjectOptions[0]}
                    onChange={setSubject}
                    options={uploadSubjectOptions}
                    className="w-full text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Paper year *</label>
                  <input
                    type="number"
                    min={2000}
                    max={2100}
                    required
                    value={year}
                    onChange={e => setYear(e.target.value)}
                    className="w-full text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Test name *</label>
                  <input
                    required
                    value={title}
                    onChange={e => setTitle(e.target.value)}
                    className="w-full text-xs"
                    placeholder="e.g. Unit Test 3"
                  />
                </div>
              </div>

              {type === 'Recent test' && (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0c111d] border border-slate-200/70 dark:border-white/10 space-y-3">
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white">Student access & release</h3>
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={completed}
                      onChange={e => {
                        setCompleted(e.target.checked);
                        if (!e.target.checked) setReleased(false);
                      }}
                    />
                    <div>
                      <span className="block text-xs font-semibold text-slate-900 dark:text-white">Test completed</span>
                      <small className="block text-[11px] text-slate-500 dark:text-slate-400">Confirm all students have finished.</small>
                    </div>
                  </label>

                  <label className="flex items-center gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={released}
                      disabled={!completed}
                      onChange={e => setReleased(e.target.checked)}
                    />
                    <div>
                      <span className="block text-xs font-semibold text-slate-900 dark:text-white">Release to students</span>
                      <small className="block text-[11px] text-slate-500 dark:text-slate-400">Paper remains locked until released.</small>
                    </div>
                  </label>

                  <Badge tone={released && completed ? 'green' : 'amber'}>
                    {released && completed ? 'Unlocked · Ready for students' : 'Locked · Awaiting teacher release'}
                  </Badge>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-white/10">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void save(true)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
                >
                  Save draft
                </button>
                <Magnet padding={8} magnetStrength={2}>
                  <button
                    disabled={busy}
                    className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs disabled:opacity-50 transition-colors"
                  >
                    {busy ? 'Saving…' : '↑ Save paper'}
                  </button>
                </Magnet>
              </div>
            </form>
          </Panel>
        </div>

        {/* Uploaded Papers List (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          <Panel
            title="Your uploaded papers"
            subtitle="Manage the library and student access."
            action={<Badge tone="purple">{papers.length} papers</Badge>}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-4">
              <Select
                value={filter}
                onChange={setFilter}
                label="Uploaded paper subject"
                options={['All subjects', ...allSubjects]}
                className="w-full text-xs"
              />
              <Select
                value={classFilter}
                onChange={setClassFilter}
                label="Uploaded paper class"
                options={['All classes', ...availableClasses]}
                className="w-full text-xs"
              />
            </div>

            <div className="space-y-3">
              {papers
                .filter(
                  p =>
                    (filter === 'All subjects' || p.subject === filter) &&
                    (classFilter === 'All classes' || (p.className || 'CS 2A') === classFilter)
                )
                .map(p => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-100 dark:border-white/10 bg-slate-50/50 dark:bg-[#101625]"
                  >
                    <div>
                      <strong className="block text-xs font-semibold text-slate-900 dark:text-white">
                        {p.subject} · {p.title}
                      </strong>
                      <small className="block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {p.type} · {p.className || 'CS 2A'} · {p.year}
                        {p.file ? ' · ' + p.file : ''}
                      </small>
                    </div>
                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <Badge tone={p.completed && p.released ? 'green' : 'amber'}>
                        {p.completed && p.released ? 'Unlocked' : 'Locked'}
                      </Badge>
                      <button
                        className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline transition-colors"
                        onClick={async () => {
                          try {
                            const patch = !p.completed
                              ? { completed: true }
                              : { released: !p.released };
                            const updated = await updatePaperRelease(p.id, patch);
                            setPapers(papers.map(x => (x.id === p.id ? updated : x)));
                            notify(
                              !p.completed
                                ? 'Test marked completed. It can now be released.'
                                : updated.released
                                  ? 'Paper released to enrolled students.'
                                  : 'Paper locked.'
                            );
                          } catch (err) {
                            notify(err instanceof Error ? err.message : 'Could not update paper state.');
                          }
                        }}
                      >
                        {!p.completed ? 'Mark completed' : p.released ? 'Lock paper' : 'Release paper'}
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
