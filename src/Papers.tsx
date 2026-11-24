import { useState } from 'react';
import { codes, type Paper, questions, subjects } from './data';
import { Badge, Heading, Icon, Panel, Select, useStored, Magnet, useTheme } from './ui';
import {
  History,
  Eye,
  Download,
  FileText,
  Lock,
  ArrowRight,
  CloudUpload,
  Clock,
  CheckCircle2,
  AlertCircle,
  FileCheck
} from 'lucide-react';

type Notify = (s: string) => void;

async function openPaper(paper: Paper, download: boolean, notify: Notify) {
  if (!paper.released || !paper.completed) {
    notify('This test paper is locked until your teacher releases it.');
    return;
  }
  const blob = await getFile(paper.id);
  if (!blob) {
    notify('No PDF is attached to this sample record. Upload a PDF in the teacher workspace to try this action.');
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  if (download) a.download = paper.file || paper.subject + '.pdf';
  else {
    a.target = '_blank';
    a.rel = 'noopener';
  }
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

function fileDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('scholarly-files', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('papers');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function putFile(id: string, file: File) {
  const db = await fileDB();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('papers', 'readwrite');
      tx.objectStore('papers').put(file, id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

async function getFile(id: string): Promise<Blob | undefined> {
  const db = await fileDB();
  try {
    return await new Promise((resolve, reject) => {
      const req = db.transaction('papers').objectStore('papers').get(id);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

const reviewContent = [
  {
    subtitle: 'Unit Test 2 · 12 Feb 2026 · 38 / 50',
    performance: 76,
    weak: '2 areas',
    minutes: 30,
    topics: [
      { name: 'Graph algorithms', percent: 40, change: '↓ 25 pts', note: '40% mastery · Compare BFS and DFS traversals.' },
      { name: 'Binary trees', percent: 60, change: '↓ 15 pts', note: '60% mastery · Construct and traverse a binary tree.' }
    ],
    plan: 'Review BFS vs. DFS (15 min), then solve two tree traversal questions (15 min).'
  },
  {
    subtitle: 'Unit Test 2 · 10 Feb 2026 · 44 / 50',
    performance: 88,
    weak: '1 area',
    minutes: 20,
    topics: [
      { name: 'SQL subqueries', percent: 70, change: '↓ 10 pts', note: '70% mastery · Focus on joins, subqueries and query optimization.' }
    ],
    plan: 'Review subquery patterns (10 min), then practice two query-optimization questions (10 min).'
  },
  {
    subtitle: 'Semester score · 123 / 150 · Question-level data pending',
    performance: 82,
    weak: 'Practice topic',
    minutes: 20,
    topics: [
      { name: 'Linear algebra proofs', percent: undefined, change: 'Practice', note: 'Suggested practice · Add question scores to identify weak topics.' }
    ],
    plan: 'Review vector space axioms (10 min), then solve two proof-based questions (10 min).'
  },
  {
    subtitle: 'Semester score · 126 / 150 · Recent paper locked',
    performance: 84,
    weak: 'Practice topic',
    minutes: 20,
    topics: [
      { name: 'Process scheduling', percent: undefined, change: 'Practice', note: 'Suggested practice · Weakness analysis unlocks with question scores.' }
    ],
    plan: 'Review scheduling algorithms (10 min), then practice two short-answer questions (10 min).'
  },
  {
    subtitle: 'Semester score · 123 / 150 · Question-level data pending',
    performance: 82,
    weak: 'Practice topic',
    minutes: 20,
    topics: [
      { name: 'Routing & subnetting', percent: undefined, change: 'Practice', note: 'Suggested practice · Add question scores for a personalized review.' }
    ],
    plan: 'Review routing concepts (10 min), then practice two subnetting questions (10 min).'
  }
];

export function PaperLibrary({
  papers,
  review,
  notify
}: {
  papers: Paper[];
  review: (id: string) => void;
  notify: Notify;
}) {
  const [tab, setTab] = useState('All papers');
  const [subject, setSubject] = useState('All subjects');
  const [year, setYear] = useState('All years');
  const [history, setHistory] = useState(false);

  const visible = papers.filter(
    p => (subject === 'All subjects' || p.subject === subject) && (year === 'All years' || p.year === year)
  );
  const archive = visible.filter(p => p.type === 'Previous year');
  const recent = visible.filter(p => p.type === 'Recent test' && (p.id !== 'ds3' || p.released));

  const [reviewScores] = useStored<number[]>('review:ds2', questions.map(q => q.score));
  const scoreTotal = reviewScores.reduce((sum, n) => sum + n, 0);
  const open = (paper: Paper, download: boolean) =>
    void openPaper(paper, download, notify).catch(() => notify('Could not open the stored PDF.'));

  return (
    <div className="space-y-6">
      <Heading
        eyebrow="QUESTION PAPERS"
        title="Practice with purpose."
        subtitle="Past papers, recent tests and insights that tell you where to focus."
        action={
          <button
            onClick={() => setHistory(!history)}
            className="px-4 py-2 rounded-xl bg-white border border-slate-200/80 hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-2xs transition-all flex items-center gap-1.5"
          >
            <History size={14} className="text-indigo-600" />
            <span>My practice history</span>
          </button>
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
        <Panel title="My practice history" subtitle="Personal question scores saved on this device.">
          <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 border border-slate-100">
          <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 dark:bg-[#0c111d] border border-slate-100 dark:border-white/10">
            <div className="flex items-center gap-3">
              <span className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-700 font-bold text-xs flex items-center justify-center shrink-0">
              <span className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-bold text-xs flex items-center justify-center shrink-0">
                DS
              </span>
              <div>
                <strong className="block text-xs font-semibold text-slate-900">Data Structures · Unit Test 2</strong>
                <small className="block text-[11px] text-slate-500">Current personal review scores</small>
                <strong className="block text-xs font-semibold text-slate-900 dark:text-white">Data Structures · Unit Test 2</strong>
                <small className="block text-[11px] text-slate-500 dark:text-slate-400">Current personal review scores</small>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <strong className="text-xs font-bold text-slate-900 font-mono">{scoreTotal} / 50</strong>
              <strong className="text-xs font-bold text-slate-900 dark:text-white font-mono">{scoreTotal} / 50</strong>
              <button
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-1"
                className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 flex items-center gap-1 transition-colors"
                onClick={() => review('ds2')}
              >
                <span>Continue review</span>
                <ArrowRight size={13} />
              </button>
            </div>
          </div>
        </Panel>
      )}

      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 p-2 bg-slate-100/60 rounded-2xl border border-slate-200/60">
        <div className="inline-flex items-center bg-white p-1 rounded-xl border border-slate-200/70 shadow-2xs">
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 p-2 bg-slate-100/60 dark:bg-white/5 rounded-2xl border border-slate-200/60 dark:border-white/10">
        <div className="inline-flex items-center bg-white dark:bg-[#101625] p-1 rounded-xl border border-slate-200/70 dark:border-white/10 shadow-2xs">
          {['All papers', 'Previous year', 'Recent tests'].map(t => (
            <button
              key={t}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                tab === t ? 'bg-indigo-600 text-white font-semibold shadow-xs' : 'text-slate-600 hover:text-slate-900'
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
          <Select label="Paper subject" value={subject} onChange={setSubject} options={['All subjects', ...subjects]} />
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
                  className="text-xs font-semibold text-indigo-600 hover:underline"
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
                        <td className="text-xs font-semibold text-slate-900">{p.subject}</td>
                        <td className="text-xs font-mono text-slate-600">{p.year}</td>
                        <td className="text-xs text-slate-500">End semester · 100 marks</td>
                        <td className="text-xs font-semibold text-slate-900 dark:text-white">{p.subject}</td>
                        <td className="text-xs font-mono text-slate-600 dark:text-slate-400">{p.year}</td>
                        <td className="text-xs text-slate-500 dark:text-slate-400">End semester · 100 marks</td>
                        <td>
                          <div className="flex items-center gap-2">
                            <button
                              className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                              className="p-1.5 text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-white/10 rounded-lg transition-colors"
                              aria-label={'View ' + p.subject + ' ' + p.year}
                              onClick={() => open(p, false)}
                            >
                              <Eye size={15} />
                            </button>
                            <button
                              className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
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
                      className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-100 bg-slate-50/50"
                      className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-100 dark:border-white/10 bg-slate-50/50 dark:bg-[#101625]"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                            unlocked ? 'bg-indigo-50 text-indigo-600' : 'bg-slate-200/70 text-slate-400'
                            unlocked
                              ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400'
                              : 'bg-slate-200/70 dark:bg-white/10 text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {unlocked ? <FileText size={16} /> : <Lock size={15} />}
                        </span>
                        <div className="min-w-0">
                          <strong className="block text-xs font-semibold text-slate-900 truncate">{p.subject}</strong>
                          <small className="block text-[11px] text-slate-500 truncate">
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
                            className="px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 font-semibold text-xs hover:bg-indigo-100 transition-colors"
                            className="px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-semibold text-xs hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors"
                            onClick={() => review(p.id)}
                          >
                            Score paper →
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400 font-medium">Test incomplete</span>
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
        <div className="lg:col-span-5 space-y-6">
          {subjects
            .filter(s => subject === 'All subjects' || s === subject)
            .map(s => {
              const i = subjects.indexOf(s);
              const content = reviewContent[i];
              return (
                <Panel title={s + ' review'} subtitle={content.subtitle} key={s}>
                  <div className="space-y-2 mb-4">
                    <div className="flex items-center justify-between text-xs text-slate-600">
                    <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                      <span>Performance</span>
                      <strong className="text-indigo-600 font-bold font-mono">{content.performance}%</strong>
                      <strong className="text-indigo-600 dark:text-indigo-400 font-bold font-mono">{content.performance}%</strong>
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-600">
                    <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                      <span>{i < 2 ? 'Weak topics' : 'Suggested focus'}</span>
                      <strong className="text-slate-900 font-semibold">{content.weak}</strong>
                      <strong className="text-slate-900 dark:text-white font-semibold">{content.weak}</strong>
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-600">
                    <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                      <span>Recommended review</span>
                      <strong className="text-slate-900 font-semibold">{content.minutes} min</strong>
                      <strong className="text-slate-900 dark:text-white font-semibold">{content.minutes} min</strong>
                    </div>
                  </div>

                  <div className="space-y-3 pt-3 border-t border-slate-100">
                  <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-white/10">
                    {content.topics.map(topic => (
                      <div key={topic.name} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <strong className="font-semibold text-slate-900">{topic.name}</strong>
                          <span className={`text-[11px] font-semibold ${i < 2 ? 'text-rose-600' : 'text-slate-400'}`}>
                          <strong className="font-semibold text-slate-900 dark:text-white">{topic.name}</strong>
                          <span className={`text-[11px] font-semibold ${i < 2 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400 dark:text-slate-500'}`}>
                            {topic.change}
                          </span>
                        </div>
                        {topic.percent !== undefined && (
                          <div className="h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
                          <div className="h-1.5 w-full bg-slate-200 dark:bg-white/10 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${topic.percent < 50 ? 'bg-rose-500' : 'bg-indigo-600'}`}
                              className={`h-full rounded-full ${topic.percent < 50 ? 'bg-rose-500 dark:bg-rose-400' : 'bg-indigo-600 dark:bg-indigo-500'}`}
                              style={{ width: `${topic.percent}%` }}
                            />
                          </div>
                        )}
                        <p className="text-[10px] text-slate-400">{topic.note}</p>
                        <p className="text-[10px] text-slate-400 dark:text-slate-500">{topic.note}</p>
                      </div>
                    ))}
                  </div>

                  <div className="mt-4 p-3 rounded-xl bg-indigo-50/70 border border-indigo-100 text-xs text-indigo-900">
                  <div className="mt-4 p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/50 text-xs text-indigo-900 dark:text-indigo-200">
                    <strong className="block font-bold">Targeted review plan</strong>
                    <p className="text-[11px] text-indigo-800/80 mt-0.5">{content.plan}</p>
                    <p className="text-[11px] text-indigo-800/80 dark:text-indigo-300/80 mt-0.5">{content.plan}</p>
                  </div>

                  <button
                    className="w-full mt-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-xl shadow-xs transition-all flex items-center justify-center gap-1.5"
                    onClick={() => {
                      const paper = papers.find(
                        p => p.subject === s && p.type === 'Recent test' && p.released && p.completed
                      );
                      if (paper) review(paper.id);
                      else notify('No released assessment with question-level scores is available for ' + s + '.');
                    }}
                  >
                    <span>Review {s}</span>
                    <ArrowRight size={13} />
                  </button>
                  <Magnet padding={8} magnetStrength={2}>
                    <button
                      className="w-full mt-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-xl shadow-xs transition-all flex items-center justify-center gap-1.5"
                      onClick={() => {
                        const paper = papers.find(
                          p => p.subject === s && p.type === 'Recent test' && p.released && p.completed
                        );
                        if (paper) review(paper.id);
                        else notify('No released assessment with question-level scores is available for ' + s + '.');
                      }}
                    >
                      <span>Review {s}</span>
                      <ArrowRight size={13} />
                    </button>
                  </Magnet>
                </Panel>
              );
            })}
        </div>
      </div>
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

  const [saved, setSaved] = useStored<number[]>('review:' + paper.id, questionSet.map(q => q.score));
  const [scores, setScores] = useState<(number | '')[]>(saved);
  const total = scores.reduce<number>((sum, n) => sum + Number(n), 0);
  const max = questionSet.reduce((n, q) => n + q.max, 0);

  return (
    <div className="space-y-6">
      <button
        className="px-3 py-1.5 text-xs font-semibold text-indigo-600 hover:bg-indigo-50 rounded-xl transition-colors inline-flex items-center gap-1"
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
          <button
            className="px-4 py-2 rounded-xl bg-white border border-slate-200/80 hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-2xs transition-all"
            onClick={() => void openPaper(paper, false, notify).catch(() => notify('Could not open the PDF.'))}
          >
            View question paper
          </button>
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
            <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 block mb-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 block mb-1">
              YOUR TOTAL SCORE
            </span>
            <strong className="text-3xl font-bold text-slate-900 font-mono tracking-tight block">
            <strong className="text-3xl font-bold text-slate-900 dark:text-white font-mono tracking-tight block">
              {total} / {max}
            </strong>
            <p className="text-xs text-slate-500 mt-1">12 Feb 2026 · Semester 4 · CS 2A</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">12 Feb 2026 · Semester 4 · CS 2A</p>
          </div>
          <div className="text-right">
            <p className="text-xs text-slate-500 mb-2">Dr. Maya Chen · {questionSet.length} questions · 90 minutes</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">Dr. Maya Chen · {questionSet.length} questions · 90 minutes</p>
            <Badge tone="green">Unlocked · Test completed</Badge>
          </div>
        </div>
      </Panel>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7">
          <Panel title="Question-level scores" subtitle="Enter earned marks to update your personal topic analysis.">
            <form
              onSubmit={e => {
                e.preventDefault();
                if (scores.some(x => x === '')) return;
                setSaved(scores as number[]);
                notify('Personal question scores saved. Official marks are unchanged.');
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
                            <strong className="block text-xs font-semibold text-slate-900">
                            <strong className="block text-xs font-semibold text-slate-900 dark:text-white">
                              Q{i + 1} · {q.topic}
                            </strong>
                            <small className="text-slate-500">{q.description}</small>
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
                          <td className="text-xs font-mono text-slate-600">{q.max}</td>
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

              <div className="flex items-center justify-between pt-4 border-t border-slate-100 flex-wrap gap-3">
              <div className="flex items-center justify-between pt-4 border-t border-slate-100 dark:border-white/10 flex-wrap gap-3">
                <div>
                  <strong className="text-xs font-bold text-slate-900 block">
                  <strong className="text-xs font-bold text-slate-900 dark:text-white block">
                    Total: {total} / {max} · {Math.round((total / max) * 100)}%
                  </strong>
                  <small className="text-[11px] text-slate-400">Personal review only. Official marks won’t change.</small>
                  <small className="text-[11px] text-slate-400 dark:text-slate-500">Personal review only. Official marks won’t change.</small>
                </div>
                <button className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs">
                  Save scores
                </button>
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
                      <strong className="font-semibold text-slate-900">{q.topic}</strong>
                      <strong className="font-mono text-indigo-600">{Math.round((q.score / q.max) * 100)}%</strong>
                      <strong className="font-semibold text-slate-900 dark:text-white">{q.topic}</strong>
                      <strong className="font-mono text-indigo-600 dark:text-indigo-400">{Math.round((q.score / q.max) * 100)}%</strong>
                    </div>
                    <div className="h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
                    <div className="h-1.5 w-full bg-slate-200 dark:bg-white/10 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-indigo-600 rounded-full transition-all duration-300"
                        className="h-full bg-indigo-600 dark:bg-indigo-500 rounded-full transition-all duration-300"
                        style={{ width: `${(q.score / q.max) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
            </div>

            <div className="mt-5 p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-100 text-xs text-indigo-900">
            <div className="mt-5 p-3.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/50 text-xs text-indigo-900 dark:text-indigo-200">
              <strong className="block font-bold">A focused 30-minute plan</strong>
              <p className="mt-0.5 text-indigo-800/80">
              <p className="mt-0.5 text-indigo-800/80 dark:text-indigo-300/80">
                Review the weakest topic for 15 minutes, then solve two related questions for 15 minutes.
              </p>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}

export function PaperUpload({
  papers,
  setPapers,
  notify
}: {
  papers: Paper[];
  setPapers: (p: Paper[]) => void;
  notify: Notify;
}) {
  const [type, setType] = useState<Paper['type']>('Recent test');
  const [subject, setSubject] = useState(subjects[0]);
  const [year, setYear] = useState('2026');
  const [title, setTitle] = useState('Unit Test 3');
  const [file, setFile] = useState<File | null>(null);
  const [completed, setCompleted] = useState(true);
  const [released, setReleased] = useState(false);
  const [filter, setFilter] = useState('All subjects');
  const [busy, setBusy] = useState(false);

  const acceptFile = (candidate: File | undefined) => {
    if (!candidate) return;
    if (candidate.type !== 'application/pdf' && !candidate.name.toLowerCase().endsWith('.pdf')) {
      notify('Choose a PDF document.');
      return;
    }
    if (candidate.size > 20 * 1024 * 1024) {
      notify('Choose a PDF smaller than 20 MB.');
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
      const id = crypto.randomUUID();
      await putFile(id, file);
      setPapers([
        ...papers,
        {
          id,
          subject,
          title: title.trim(),
          year,
          type,
          completed: type === 'Previous year' || completed,
          released: !draft && (type === 'Previous year' || (completed && released)),
          file: file.name
        }
      ]);
      setFile(null);
      notify(draft ? 'Paper draft saved on this device.' : 'Paper saved on this device.');
    } catch {
      notify('The file could not be saved. Browser storage may be full or unavailable.');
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
          <button
            className="px-4 py-2 rounded-xl bg-white border border-slate-200/80 hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-2xs transition-all"
            onClick={() =>
              notify('Upload a PDF up to 20 MB. Recent tests require completion and release before students can access them.')
            }
          >
            Upload guidelines
          </button>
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
          <Panel title="Upload question paper" subtitle="PDF files only · Maximum size 20 MB">
            <form
              onSubmit={e => {
                e.preventDefault();
                void save();
              }}
              className="space-y-4"
            >
              <div className="inline-flex items-center bg-slate-100 p-1 rounded-xl">
              <div className="inline-flex items-center bg-slate-100 dark:bg-white/10 p-1 rounded-xl">
                {(['Previous year', 'Recent test'] as const).map(t => (
                  <button
                    type="button"
                    key={t}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                      type === t ? 'bg-white text-slate-900 font-semibold shadow-2xs' : 'text-slate-600 hover:text-slate-900'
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
                className="flex flex-col items-center justify-center p-8 border-2 border-dashed border-indigo-200 hover:border-indigo-400 bg-slate-50/70 hover:bg-indigo-50/30 rounded-2xl cursor-pointer transition-colors text-center"
                className="flex flex-col items-center justify-center p-8 border-2 border-dashed border-indigo-200 dark:border-indigo-500/30 hover:border-indigo-400 dark:hover:border-indigo-400 bg-slate-50/70 dark:bg-white/5 hover:bg-indigo-50/30 dark:hover:bg-indigo-950/20 rounded-2xl cursor-pointer transition-colors text-center"
                onDragOver={e => e.preventDefault()}
                onDrop={e => {
                  e.preventDefault();
                  acceptFile(e.dataTransfer.files[0]);
                }}
              >
                <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-3 shadow-xs">
                <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-3 shadow-xs">
                  <CloudUpload size={24} />
                </div>
                <strong className="block text-xs font-bold text-slate-900">
                <strong className="block text-xs font-bold text-slate-900 dark:text-white">
                  {file ? file.name : 'Drop your paper here, or browse files'}
                </strong>
                <small className="block text-[11px] text-slate-400 mt-1">Keep filenames clear and student-friendly.</small>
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
                <div className="flex items-center justify-between p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                <div className="flex items-center justify-between p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300">
                  <span className="font-medium">
                    {file.name} ({(file.size / 1024 / 1024).toFixed(2)} MB)
                  </span>
                  <button
                    type="button"
                    onClick={() => setFile(null)}
                    className="text-rose-600 font-bold hover:underline"
                    className="text-rose-600 dark:text-rose-400 font-bold hover:underline"
                  >
                    Remove
                  </button>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">Subject *</label>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Subject *</label>
                <Select label="Upload subject" value={subject} onChange={setSubject} options={subjects} className="w-full text-xs" />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">Paper year *</label>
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
                  <label className="block text-xs font-semibold text-slate-700">Class *</label>
                  <input readOnly value="CS 2A" className="w-full text-xs bg-slate-50 cursor-default" />
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Class *</label>
                  <input readOnly value="CS 2A" className="w-full text-xs bg-slate-50 dark:bg-white/5 cursor-default text-slate-700 dark:text-slate-300" />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">Test name *</label>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Test name *</label>
                <input
                  required
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                  className="w-full text-xs"
                  placeholder="e.g. Unit Test 3"
                />
              </div>

              {type === 'Recent test' && (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/70 space-y-3">
                  <h3 className="text-xs font-bold text-slate-900">Student access & release</h3>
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
                      <span className="block text-xs font-semibold text-slate-900">Test completed</span>
                      <small className="block text-[11px] text-slate-500">Confirm all students have finished.</small>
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
                      <span className="block text-xs font-semibold text-slate-900">Release to students</span>
                      <small className="block text-[11px] text-slate-500">Paper remains locked until released.</small>
                      <span className="block text-xs font-semibold text-slate-900 dark:text-white">Release to students</span>
                      <small className="block text-[11px] text-slate-500 dark:text-slate-400">Paper remains locked until released.</small>
                    </div>
                  </label>

                  <Badge tone={released && completed ? 'green' : 'amber'}>
                    {released && completed ? 'Unlocked · Ready for students' : 'Locked · Awaiting teacher release'}
                  </Badge>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-white/10">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void save(true)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
                >
                  Save draft
                </button>
                <button
                  disabled={busy}
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs disabled:opacity-50"
                >
                  {busy ? 'Saving…' : '↑ Save paper'}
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
            <div className="mb-4">
              <Select
                value={filter}
                onChange={setFilter}
                label="Uploaded paper subject"
                options={['All subjects', ...subjects]}
                className="w-full text-xs"
              />
            </div>

            <div className="space-y-3">
              {papers
                .filter(p => filter === 'All subjects' || p.subject === filter)
                .map(p => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-100 bg-slate-50/50"
                    className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-100 dark:border-white/10 bg-slate-50/50 dark:bg-[#101625]"
                  >
                    <div>
                      <strong className="block text-xs font-semibold text-slate-900">
                      <strong className="block text-xs font-semibold text-slate-900 dark:text-white">
                        {p.subject} · {p.title}
                      </strong>
                      <small className="block text-[11px] text-slate-500 mt-0.5">
                      <small className="block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {p.type} · CS 2A · {p.year}
                        {p.file ? ' · ' + p.file : ''}
                      </small>
                    </div>
                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <Badge tone={p.completed && p.released ? 'green' : 'amber'}>
                        {p.completed && p.released ? 'Unlocked' : 'Locked'}
                      </Badge>
                      <button
                        className="text-xs font-semibold text-indigo-600 hover:underline"
                        className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline transition-colors"
                        onClick={() => {
                          if (!p.completed) {
                            setPapers(papers.map(x => (x.id === p.id ? { ...x, completed: true } : x)));
                            notify('Test marked completed. It can now be released.');
                          } else {
                            setPapers(papers.map(x => (x.id === p.id ? { ...x, released: !x.released } : x)));
                            notify(p.released ? 'Paper locked.' : 'Paper released to the student demo workspace.');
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
