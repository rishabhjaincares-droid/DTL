import { useEffect, useState } from 'react';
import { dateLabel, downloadText, subjects, getIsoDate } from './data';
import {
  assessmentKinds,
  attendanceSlots,
  attendanceSessionId,
  gradeFor,
  type AcademicStudent,
  type AttendanceSession,
  type Assessment
} from './academic-data';
import {
  createIntervention,
  fetchClassMisconceptions,
  fetchInterventions,
  fetchQuizMastery,
  updateAcademicConfig,
  updateIntervention,
  updateStudentClass,
  updateStudentRollNo,
  type AcademicResources,
  type ClassMisconception,
  type QuizMastery,
  type TeacherCourse,
  type TeacherIntervention
} from './backend';
import { Badge, Heading, Metrics, Panel, Select, Magnet } from './ui';
import { AttendanceSimulatorPanel, SgpaSimulatorPanel } from './SimulatorPanel';
import {
  Download,
  CheckCircle2,
  AlertCircle,
  Clock,
  ArrowRight,
  Search,
  BookOpen,
  CalendarCheck,
  TrendingUp,
  AlertTriangle,
  Pencil,
  Check,
  X
} from 'lucide-react';

const pct = (n: number | null) => (n === null ? '—' : n.toFixed(1) + '%');
const sum = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0);
const normClass = (v?: string) => (v || 'CS2A').replace(/\s+/g, '').toUpperCase();
const displayRoll = (s: { id: string; rollNo?: string }) => s.rollNo || s.id;

function uniqueClassOptions(classes: string[], extra: (string | undefined)[]) {
  const seen = new Set<string>();
  const list: string[] = [];
  for (const raw of [...classes, ...extra]) {
    const clean = (raw || '').trim();
    if (!clean) continue;
    const key = normClass(clean);
    if (!seen.has(key)) {
      seen.add(key);
      list.push(clean);
    }
  }
  return ['All classes', ...list];
}

function RollNoCell({
  student,
  onSaved,
  notify
}: {
  student: AcademicStudent;
  onSaved?: () => void;
  notify?: (msg: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState(displayRoll(student));
  const [busy, setBusy] = useState(false);

  if (!editing) {
    return (
      <div className="inline-flex items-center gap-1.5 font-mono text-xs">
        <span>{displayRoll(student)}</span>
        {onSaved && (
          <button
            type="button"
            title="Edit roll number"
            aria-label={`Edit roll number for ${student.name}`}
            onClick={() => {
              setVal(displayRoll(student));
              setEditing(true);
            }}
            className="p-1 rounded-md text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-white/10 transition-colors"
          >
            <Pencil size={11} />
          </button>
        )}
      </div>
    );
  }

  async function save() {
    if (!val.trim() || busy) return;
    setBusy(true);
    try {
      const res = await updateStudentRollNo(student.id, val.trim());
      notify?.(`Updated roll number for ${student.name} to ${res.rollNo}.`);
      setEditing(false);
      onSaved?.();
    } catch (err) {
      notify?.(err instanceof Error ? err.message : 'Could not update roll number.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="inline-flex items-center gap-1">
      <input
        value={val}
        onChange={e => setVal(e.target.value.toUpperCase())}
        maxLength={30}
        aria-label={`New roll number for ${student.name}`}
        className="w-24 px-2 py-1 text-xs font-mono uppercase rounded-lg border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-[#101625]"
        onKeyDown={e => {
          if (e.key === 'Enter') {
            e.preventDefault();
            void save();
          } else if (e.key === 'Escape') {
            setEditing(false);
          }
        }}
        autoFocus
      />
      <button
        type="button"
        disabled={busy}
        onClick={() => void save()}
        aria-label="Save roll number"
        className="p-1 rounded-md bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
      >
        <Check size={11} />
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={() => setEditing(false)}
        aria-label="Cancel editing roll number"
        className="p-1 rounded-md border border-slate-200 dark:border-white/10 text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10"
      >
        <X size={11} />
      </button>
    </div>
  );
}

function ClassCell({
  student,
  classChoices = [],
  onSaved,
  notify
}: {
  student: AcademicStudent;
  classChoices?: string[];
  onSaved?: () => void;
  notify?: (msg: string) => void;
}) {
  const current = student.className && !student.className.startsWith('unassigned-') ? student.className : 'Unassigned';
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState(current);
  const [busy, setBusy] = useState(false);

  if (!editing) {
    return (
      <div className="inline-flex items-center gap-1.5 text-xs">
        <Badge tone={current === 'Unassigned' ? 'amber' : 'neutral'}>{current}</Badge>
        {onSaved && (
          <button
            type="button"
            title="Assign or change class"
            aria-label={`Change class for ${student.name}`}
            onClick={() => {
              setVal(current === 'Unassigned' ? (classChoices[0] ?? 'CS 2A') : current);
              setEditing(true);
            }}
            className="p-1 rounded-md text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-white/10 transition-colors"
          >
            <Pencil size={11} />
          </button>
        )}
      </div>
    );
  }

  async function save() {
    if (!val.trim() || busy) return;
    setBusy(true);
    try {
      const res = await updateStudentClass(student.id, val.trim());
      notify?.(`Assigned ${student.name} to ${res.className}.`);
      setEditing(false);
      onSaved?.();
    } catch (err) {
      notify?.(err instanceof Error ? err.message : 'Could not update class.');
    } finally {
      setBusy(false);
    }
  }

  const listId = `class-choices-${student.id}`;
  return (
    <div className="inline-flex items-center gap-1">
      <input
        list={listId}
        value={val}
        onChange={e => setVal(e.target.value)}
        maxLength={40}
        aria-label={`New class for ${student.name}`}
        placeholder="e.g. CS 2B"
        className="w-24 px-2 py-1 text-xs rounded-lg border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-[#101625]"
        onKeyDown={e => {
          if (e.key === 'Enter') {
            e.preventDefault();
            void save();
          } else if (e.key === 'Escape') {
            setEditing(false);
          }
        }}
        autoFocus
      />
      <datalist id={listId}>
        {Array.from(new Set(classChoices.filter(c => c && c !== 'All classes'))).map(c => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <button
        type="button"
        disabled={busy}
        onClick={() => void save()}
        aria-label="Save class"
        className="p-1 rounded-md bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
      >
        <Check size={11} />
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={() => setEditing(false)}
        aria-label="Cancel editing class"
        className="p-1 rounded-md border border-slate-200 dark:border-white/10 text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10"
      >
        <X size={11} />
      </button>
    </div>
  );
}

const person = (student: AcademicStudent) => (
  <div className="flex items-center gap-3">
    <span className="w-8 h-8 rounded-full bg-indigo-50 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 font-bold text-xs flex items-center justify-center shrink-0">
      {student.initials}
    </span>
    <div>
      <strong className="block text-xs font-semibold text-slate-900 dark:text-white">{student.name}</strong>
      <small className="block text-[11px] text-slate-500 dark:text-slate-400">{displayRoll(student)} · {student.className || 'CS 2A'}</small>
    </div>
  </div>
);

export function AcademicChart({ students }: { students: AcademicStudent[] }) {
  return (
    <div className="py-4 space-y-3" aria-label="Published assessment averages">
      <div className="flex items-end justify-around gap-4 h-48 px-4 pt-6 bg-slate-50/60 dark:bg-white/5 rounded-2xl border border-slate-100 dark:border-white/5">
        {assessmentKinds.map((kind, index) => {
          const scores = students
            .flatMap(student => student.subjects.map(subject => subject.scores[index]))
            .filter((n): n is number => n !== null);
          const average = scores.length ? (sum(scores) / scores.length / 50) * 100 : null;
          return (
            <div className="flex flex-col items-center gap-2 flex-1 max-w-[90px]" key={kind}>
              <strong className="text-xs font-bold text-indigo-600 dark:text-indigo-400 font-mono">{pct(average)}</strong>
              <div className="w-full h-32 bg-slate-200/80 dark:bg-slate-800 rounded-xl overflow-hidden flex items-end">
                <div
                  className="w-full bg-gradient-to-t from-indigo-600 to-indigo-500 dark:from-indigo-500 dark:to-indigo-400 rounded-t-xl transition-all duration-500"
                  style={{ height: `${average ?? 0}%` }}
                />
              </div>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 text-center truncate w-full">{kind}</span>
            </div>
          );
        })}
      </div>
      <p className="text-[11px] text-slate-400 dark:text-slate-500 text-center">Calculated from available published scores.</p>
    </div>
  );
}

export function StudentMarks({ student, exportReport }: { student: AcademicStudent; exportReport: () => void }) {
  const complete = student.subjects.filter(row => row.complete);
  const maxCredits = student.subjects.reduce((s, r) => s + r.credits, 0) || 20;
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
  return (
    <div className="space-y-6">
      <Heading
        eyebrow="MARKS & PERFORMANCE"
        title="See how far you’ve come."
        subtitle="Published subject scores, grades and semester progress."
        action={
          <Magnet padding={10} magnetStrength={2}>
            <button
              onClick={exportReport}
              className="px-4 py-2 rounded-xl bg-white dark:bg-[#101625] border border-slate-200/80 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5 text-xs font-semibold text-slate-700 dark:text-slate-300 shadow-2xs transition-all flex items-center gap-1.5"
            >
              <Download size={13} />
              <span>Download report</span>
            </button>
          </Magnet>
        }
      />

      <Metrics
        items={[
          {
            label: 'Published average',
            value: pct(student.semesterAverage),
            note: student.totalEarned + ' of ' + student.totalPossible + ' published marks',
            icon: 'ChartNoAxesCombined1',
            tone: 'muted'
          },
          {
            label: 'SGPA estimate',
            value: student.sgpa?.toFixed(1) ?? '—',
            note: 'Based on ' + complete.length + ' fully assessed subjects',
            icon: 'ChartNoAxesCombined1',
            tone: 'muted'
          },
          {
            label: 'Credits earned',
            value: `${student.creditsEarned} / ${maxCredits}`,
            note: 'Fully assessed, passing subjects only',
            icon: 'BookOpen',
            tone: 'muted'
          },
          {
            label: 'Subjects passed',
            value: `${student.passed} / ${student.subjects.length}`,
            note: 'Complete published assessments only',
            icon: 'CircleCheck',
            tone: 'muted'
          }
        ]}
      />

      <Panel
        title="Subject-wise performance"
        subtitle={`${student.className && !student.className.startsWith('unassigned-') ? student.className : 'Unassigned class'} · ${student.subjects.length} enrolled subject(s)`}
        action={<Badge tone="green">Database records</Badge>}
      >
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {['SUBJECT', 'CREDITS', 'TEST 1 / 50', 'TEST 2 / 50', 'COURSE / 50', 'TOTAL', 'GRADE', 'CHANGE'].map(
                  x => (
                    <th key={x}>{x}</th>
                  )
                )}
              </tr>
            </thead>
            <tbody>
              {student.subjects.map(row => (
                <tr key={row.subject}>
                  <td>
                    <strong className="block text-xs font-semibold text-slate-900 dark:text-white">{row.subject}</strong>
                    <small className="text-slate-500 dark:text-slate-400">
                      {row.code} · {row.complete ? 'Complete' : 'Partial / unpublished'}
                    </small>
                    {row.assessments && row.assessments.some(a => !assessmentKinds.includes(a.kind as any)) && (
                      <div className="flex flex-wrap gap-1 mt-1">
                        {row.assessments
                          .filter(a => !assessmentKinds.includes(a.kind as any))
                          .map(a => (
                            <span
                              key={a.kind}
                              className="inline-flex items-center px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-[10px] font-medium text-indigo-700 dark:text-indigo-300"
                            >
                              {a.kind}: {a.score ?? '—'}/{a.maxScore}
                            </span>
                          ))}
                      </div>
                    )}
                  </td>
                  <td className="text-xs font-mono">{row.credits}</td>
                  {row.scores.map((value, i) => (
                    <td key={i} className="text-xs font-mono">
                      {value ?? '—'}
                    </td>
                  ))}
                  <td>
                    <strong className="text-xs font-bold text-slate-900 dark:text-white font-mono">
                      {row.total} / {row.maximum}
                    </strong>
                  </td>
                  <td>
                    <Badge tone={row.grade === 'F' ? 'red' : 'green'}>{row.grade}</Badge>
                  </td>
                  <td className="text-xs font-mono">
                    {row.change === null ? (
                      '—'
                    ) : (
                      <span className={row.change < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}>
                        {(row.change < 0 ? '↓ ' : '↑ ') + Math.abs(row.change).toFixed(1) + '%'}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
              <tr className="total-row font-semibold bg-slate-50/70 dark:bg-white/5">
                <td colSpan={5}>Published semester total</td>
                <td className="font-mono">
                  {student.totalEarned} / {student.totalPossible}
                </td>
                <td colSpan={2} className="font-mono">
                  {pct(student.semesterAverage)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-4">
          A dash means unpublished or not yet entered. Totals exclude those scores. SGPA is an estimate using the demo grade scale.
        </p>
      </Panel>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7">
          <Panel title="Assessment performance" subtitle="Your published averages across subjects">
            <AcademicChart students={[student]} />
          </Panel>
        </div>

        <div className="lg:col-span-5">
          <Panel title="What your grades mean" subtitle="Calculated from current published scores">
            <div className="space-y-3">
              {['A+', 'A', 'B+', 'B', 'C', 'F'].map(grade => {
                const count = student.subjects.filter(row => row.grade === grade).length;
                return count ? (
                  <div
                    key={grade}
                    className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-100 dark:border-white/5"
                  >
                    <Badge tone={grade === 'F' ? 'red' : 'green'}>{grade}</Badge>
                    <strong className="text-xs font-semibold text-slate-900 dark:text-white">
                      {count} {count === 1 ? 'subject' : 'subjects'}
                    </strong>
                  </div>
                ) : null;
              })}
            </div>
            <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-4 leading-relaxed">
              Grade scale: A+ ≥90 · A ≥80 · B+ ≥70 · B ≥60 · C ≥50. Grade points: 10, 9, 8, 7, 6; below 50 earns 0.
            </p>
          </Panel>
        </div>
      </div>

      <SgpaSimulatorPanel student={student} />

      <Panel
        title="Mastery progression over time"
        subtitle="Recent adaptive concept drills and topic-level progress"
        action={<Badge tone="purple">{mastery?.recentAttempts.length ?? 0} attempts</Badge>}
      >
        {!mastery || mastery.recentAttempts.length === 0 ? (
          <p className="text-xs text-slate-400 dark:text-slate-500 py-4 text-center">
            No adaptive drill attempts recorded yet. Launch an adaptive drill in Question Papers to track mastery over time.
          </p>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {Object.entries(mastery.bySubject).map(([subj, stat]) => (
                <div key={subj} className="p-3 rounded-xl border border-slate-100 dark:border-white/10 bg-slate-50/60 dark:bg-[#0c111d] space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <strong className="font-semibold text-slate-900 dark:text-white truncate">{subj}</strong>
                    <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">{stat.masteryPercent}%</span>
                  </div>
                  <div className="h-1.5 w-full bg-slate-200 dark:bg-white/10 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${stat.masteryPercent < 75 ? 'bg-amber-500' : 'bg-emerald-500'}`}
                      style={{ width: `${stat.masteryPercent}%` }}
                    />
                  </div>
                  <small className="block text-[10px] text-slate-500 dark:text-slate-400">
                    {stat.attempts} drill(s){stat.weakTopics.length ? ` · Focus: ${stat.weakTopics.join(', ')}` : ' · On track'}
                  </small>
                </div>
              ))}
            </div>
            <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-white/10">
              {mastery.recentAttempts.slice(0, 6).map((a, idx) => (
                <div key={idx} className="flex items-center justify-between text-xs py-1.5 px-2.5 rounded-lg bg-white dark:bg-[#101625] border border-slate-100 dark:border-white/5">
                  <span className="text-slate-700 dark:text-slate-300 truncate">
                    <strong>{a.subject}</strong> · {a.topic}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] text-slate-400">{new Date(a.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}</span>
                    <Badge tone={a.percent >= 75 ? 'green' : 'amber'}>
                      {a.score}/{a.total} ({a.percent}%)
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </Panel>
    </div>
  );
}

export function StudentAttendance({ student, exportReport }: { student: AcademicStudent; exportReport: () => void }) {
  const [all, setAll] = useState(false);
  const risk = student.subjects.filter(row => row.attendancePercent < 75);
  const recovery = [...risk].sort((a, b) => b.recovery - a.recovery)[0];

  return (
    <div className="space-y-6">
      <Heading
        eyebrow="ATTENDANCE"
        title="Show up for your future."
        subtitle="Historical totals plus attendance recorded by your teacher."
        action={
          <Magnet padding={10} magnetStrength={2}>
            <button
              onClick={exportReport}
              className="px-4 py-2 rounded-xl bg-white dark:bg-[#101625] border border-slate-200/80 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5 text-xs font-semibold text-slate-700 dark:text-slate-300 shadow-2xs transition-all flex items-center gap-1.5"
            >
              <Download size={13} />
              <span>Download report</span>
            </button>
          </Magnet>
        }
      />

      <Metrics
        items={[
          {
            label: 'Overall attendance',
            value: pct(student.attendancePercent),
            note: student.attended + ' of ' + student.held + ' classes attended',
            icon: 'CalendarCheck',
            tone: student.attendancePercent < 75 ? 'amber-text' : 'muted'
          },
          {
            label: 'Subjects at risk',
            value: String(risk.length).padStart(2, '0'),
            note: 'Attendance below 75% threshold',
            icon: 'Clock',
            tone: risk.length ? 'amber-text' : 'muted'
          },
          {
            label: 'Classes to recover',
            value: String(recovery?.recovery ?? 0).padStart(2, '0'),
            note: recovery ? recovery.subject + ' needs attention' : 'All subjects above 75%',
            icon: 'TrendingUp',
            tone: 'muted'
          },
          {
            label: 'On-track subjects',
            value: student.subjects.length - risk.length + ' / ' + student.subjects.length,
            note: 'Eligible for end-semester exams',
            icon: 'CircleCheck',
            tone: 'muted'
          }
        ]}
      />

      <Panel
        title="Subject-wise attendance"
        subtitle="Live totals updated from classroom sessions"
        action={
          <button
            className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
            onClick={() => setAll(!all)}
          >
            {all ? 'Show concise' : 'Show breakdown'} →
          </button>
        }
      >
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>SUBJECT</th>
                <th>ATTENDED</th>
                <th>HELD</th>
                <th>PERCENTAGE</th>
                <th>STATUS</th>
                {all && <th>RECOVERY PLAN</th>}
              </tr>
            </thead>
            <tbody>
              {student.subjects.map(row => (
                <tr key={row.subject}>
                  <td>
                    <strong className="block text-xs font-semibold text-slate-900 dark:text-white">{row.subject}</strong>
                    <small className="text-slate-500 dark:text-slate-400">{row.code}</small>
                  </td>
                  <td className="text-xs font-mono">{row.attended}</td>
                  <td className="text-xs font-mono">{row.held}</td>
                  <td>
                    <div className="flex items-center gap-2">
                      <strong className="text-xs font-bold text-slate-900 dark:text-white font-mono">{pct(row.attendancePercent)}</strong>
                      <div className="w-16 h-1.5 bg-slate-200 dark:bg-white/10 rounded-full overflow-hidden hidden sm:block">
                        <div
                          className={`h-full rounded-full ${
                            row.attendancePercent < 75 ? 'bg-amber-500' : 'bg-emerald-500'
                          }`}
                          style={{ width: `${Math.min(100, row.attendancePercent)}%` }}
                        />
                      </div>
                    </div>
                  </td>
                  <td>
                    <Badge tone={row.attendancePercent < 75 ? 'amber' : 'green'}>
                      {row.attendancePercent < 75 ? 'Attention needed' : 'Good standing'}
                    </Badge>
                  </td>
                  {all && (
                    <td className="text-xs text-slate-500 dark:text-slate-400">
                      {row.attendancePercent < 75
                        ? `Attend next ${row.recovery} consecutive classes to reach 75%`
                        : 'On track to meet exam criteria'}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <AttendanceSimulatorPanel student={student} />
    </div>
  );
}

export function AttendanceTracker({
  resources,
  saving,
  notify,
  onDirtyChange,
  classes = [],
  courses = [],
  onRefresh
}: {
  resources: AcademicResources;
  saving: boolean;
  notify: (msg: string) => void;
  onDirtyChange: (dirty: boolean) => void;
  classes?: string[];
  courses?: TeacherCourse[];
  onRefresh?: () => void;
}) {
  const roster = resources.data.students;
  const [selectedClass, setSelectedClass] = useState('All classes');
  const classSubjects =
    selectedClass === 'All classes'
      ? resources.data.teachableSubjects
      : Array.from(
          new Set(
            courses
              .filter(c => normClass(c.className) === normClass(selectedClass))
              .map(c => c.subject)
              .filter(s => resources.data.teachableSubjects.includes(s))
          )
        );
  const subjectOptions = classSubjects.length ? classSubjects : resources.data.teachableSubjects;
  const [subject, setSubject] = useState(subjectOptions[0] ?? resources.data.teachableSubjects[0]);
  const [date, setDate] = useState(getIsoDate(0));
  const [slot, setSlot] = useState<string>(attendanceSlots[0]);
  const [customSlots, setCustomSlots] = useState<string[]>([]);
  const [showSlotForm, setShowSlotForm] = useState(false);
  const [newSlotType, setNewSlotType] = useState<'regular' | 'extra' | 'preponed' | 'postponed'>('extra');
  const [newSlotLabel, setNewSlotLabel] = useState('16:00–17:00 · Extra Class');
  const [query, setQuery] = useState('');
  const [drafts, setDrafts] = useState<
    Record<
      string,
      {
        status: 'held' | 'cancelled';
        sessionType: 'regular' | 'extra' | 'preponed' | 'postponed';
        records: Record<string, boolean | null>;
      }
    >
  >({});

  const slotOptions = Array.from(
    new Set([
      ...attendanceSlots,
      ...resources.attendanceSessions.filter(s => s.subject === subject).map(s => s.slot),
      ...customSlots
    ])
  );

  useEffect(() => {
    if (subjectOptions.length && !subjectOptions.includes(subject)) {
      setSubject(subjectOptions[0]);
    }
  }, [selectedClass, subjectOptions.join(',')]);

  const classOptions = uniqueClassOptions(classes, [
    ...roster.map(s => s.className),
    ...resources.attendanceSessions.map(s => s.className)
  ]);
  const filteredRoster =
    selectedClass === 'All classes'
      ? roster
      : roster.filter(student => normClass(student.className) === normClass(selectedClass));

  const subjIdx = subjects.indexOf(subject);
  const slotIdx = attendanceSlots.indexOf(slot as typeof attendanceSlots[number]);
  const slugify = (val: string) =>
    val
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 24) || 'item';
  const id =
    subjIdx >= 0 && slotIdx >= 0
      ? attendanceSessionId(subjIdx, date, slotIdx)
      : `attendance-${slugify(subject)}-${date}-${slugify(slot)}`;
  const saved = resources.attendanceSessions.find(item => item.id === id);
  const empty = Object.fromEntries(roster.map(student => [student.id, null]));
  const currentDraft = drafts[id];
  const sessionStatus: 'held' | 'cancelled' = currentDraft?.status ?? saved?.status ?? 'held';
  const sessionType: 'regular' | 'extra' | 'preponed' | 'postponed' =
    currentDraft?.sessionType ?? saved?.sessionType ?? 'regular';
  const record = currentDraft?.records ?? (saved?.status === 'cancelled' ? empty : saved?.records) ?? empty;
  const dirty =
    sessionStatus !== (saved?.status ?? 'held') ||
    (sessionStatus === 'cancelled' && !saved) ||
    (sessionStatus === 'held' &&
      roster.some(student => record[student.id] !== (saved?.status === 'cancelled' ? null : (saved?.records[student.id] ?? null))));
  const anyDirty = Object.entries(drafts).some(([key, val]) => {
    const orig = resources.attendanceSessions.find(session => session.id === key);
    if (val.status !== (orig?.status ?? 'held')) return true;
    if (val.status === 'cancelled' && !orig) return true;
    if (val.status === 'held') {
      return roster.some(student => val.records[student.id] !== (orig?.records[student.id] ?? null));
    }
    return false;
  });

  useEffect(() => {
    onDirtyChange(anyDirty);
    return () => onDirtyChange(false);
  }, [anyDirty, onDirtyChange]);

  const present = Object.values(record).filter(value => value === true).length;
  const absent = Object.values(record).filter(value => value === false).length;
  const pending = sessionStatus === 'cancelled' ? 0 : roster.length - present - absent;
  const setRecord = (value: Record<string, boolean | null>) =>
    setDrafts(current => ({
      ...current,
      [id]: { status: 'held', sessionType, records: value }
    }));

  const toggleCancelled = () => {
    const nextStatus = sessionStatus === 'cancelled' ? 'held' : 'cancelled';
    setDrafts(current => ({
      ...current,
      [id]: { status: nextStatus, sessionType, records: record }
    }));
  };

  const addCustomSlot = () => {
    const trimmed = newSlotLabel.trim();
    if (trimmed.length < 3) {
      notify('Enter a slot label (at least 3 characters).');
      return;
    }
    setCustomSlots(prev => (prev.includes(trimmed) ? prev : [...prev, trimmed]));
    setSlot(trimmed);
    const slug = `attendance-${slugify(subject)}-${date}-${slugify(trimmed)}`;
    setDrafts(current => ({
      ...current,
      [slug]: { status: 'held', sessionType: newSlotType, records: empty }
    }));
    setShowSlotForm(false);
  };

  const save = () => {
    if (sessionStatus === 'held' && pending) {
      notify('Mark every student before saving.');
      return;
    }
    const session: AttendanceSession = {
      id,
      subject,
      className: selectedClass === 'All classes' ? undefined : selectedClass,
      date,
      slot,
      status: sessionStatus,
      sessionType,
      records: sessionStatus === 'cancelled' ? {} : (record as Record<string, boolean>)
    };
    resources.setAttendanceSessions(current =>
      current.some(item => item.id === id) ? current.map(item => (item.id === id ? session : item)) : [...current, session]
    );
    notify(
      sessionStatus === 'cancelled'
        ? 'Cancelled session recorded. It will not be counted in held lectures.'
        : 'Attendance queued for the database. Student totals update after the save completes.'
    );
  };

  const subjectRows = roster.map(student => student.subjects.find(row => row.subject === subject)!);
  const held = sum(subjectRows.map(row => row.held));
  const attended = sum(subjectRows.map(row => row.attended));

  return (
    <div className="space-y-6">
      <Heading
        eyebrow="CLASSROOM ATTENDANCE"
        title="Mark roll call quickly and accurately."
        subtitle="Record regular, extra, preponed, postponed, or cancelled sessions."
      />

      <div className="space-y-3 p-2.5 bg-slate-100/60 dark:bg-white/5 rounded-2xl border border-slate-200/60 dark:border-white/10">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-wrap">
            <Select label="Class section" value={selectedClass} onChange={setSelectedClass} options={classOptions} />
            <Select label="Subject" value={subject} onChange={setSubject} options={subjectOptions} />
            <Select label="Session slot" value={slot} onChange={setSlot} options={slotOptions} />
            <button
              type="button"
              onClick={() => setShowSlotForm(v => !v)}
              className="px-3 py-1.5 rounded-xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/70 dark:bg-indigo-950/40 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition-colors"
            >
              + Extra / Custom slot
            </button>
            <input
              type="date"
              value={date}
              min="2026-02-16"
              onChange={e => setDate(e.target.value)}
              className="text-xs px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#101625] text-slate-700 dark:text-slate-300"
            />
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={toggleCancelled}
              className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                sessionStatus === 'cancelled'
                  ? 'border-amber-400 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  : 'border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5'
              }`}
            >
              {sessionStatus === 'cancelled' ? 'Restore as held class' : 'No class / Cancelled'}
            </button>
            {sessionStatus === 'held' && (
              <button
                type="button"
                onClick={() => setRecord(Object.fromEntries(roster.map(student => [student.id, true])))}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
              >
                Mark all present
              </button>
            )}
            <Magnet padding={8} magnetStrength={2}>
              <button
                onClick={save}
                disabled={saving || !dirty}
                className="px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs shadow-xs disabled:opacity-50 transition-colors"
              >
                {saving ? 'Saving…' : sessionStatus === 'cancelled' ? 'Save cancellation' : 'Save session'}
              </button>
            </Magnet>
          </div>
        </div>

        {showSlotForm && (
          <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-200/70 dark:border-white/10">
            <Select
              label="Session type"
              value={newSlotType}
              onChange={val => {
                const t = val as 'regular' | 'extra' | 'preponed' | 'postponed';
                setNewSlotType(t);
                const labelMap = {
                  extra: '16:00–17:00 · Extra Class',
                  preponed: '08:00–09:00 · Preponed Lecture',
                  postponed: '15:00–16:00 · Postponed Lecture',
                  regular: '10:00–11:00 · Lecture'
                };
                setNewSlotLabel(labelMap[t]);
              }}
              options={['extra', 'preponed', 'postponed', 'regular']}
            />
            <input
              type="text"
              value={newSlotLabel}
              onChange={e => setNewSlotLabel(e.target.value)}
              placeholder="e.g. 16:00–17:00 · Extra Class"
              className="flex-1 min-w-[220px] px-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#101625] text-slate-900 dark:text-white"
            />
            <button
              type="button"
              onClick={addCustomSlot}
              className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
            >
              Use slot
            </button>
            <button
              type="button"
              onClick={() => setShowSlotForm(false)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs text-slate-600 dark:text-slate-300"
            >
              Cancel
            </button>
          </div>
        )}
      </div>

      <Panel
        title={`${subject} · ${slot}${sessionStatus === 'cancelled' ? ' (Cancelled)' : ''}`}
        subtitle={
          sessionStatus === 'cancelled'
            ? `${dateLabel(date)} · ${selectedClass} · Class not taken — excluded from held count`
            : `${dateLabel(date)} · ${selectedClass} · ${filteredRoster.filter(s => record[s.id] === true).length} / ${filteredRoster.length} students present`
        }
        action={
          <Badge tone={sessionStatus === 'cancelled' ? 'amber' : dirty || pending ? 'amber' : 'green'}>
            {saving
              ? 'Saving…'
              : sessionStatus === 'cancelled'
                ? dirty
                  ? 'Draft · Cancelled'
                  : 'Cancelled in database'
                : dirty
                  ? 'Draft · Unsaved changes'
                  : saved
                    ? 'Saved in database'
                    : 'Not recorded'}
          </Badge>
        }
      >
        {sessionStatus === 'cancelled' && (
          <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-500/30 text-xs text-amber-800 dark:text-amber-300">
            This class session is marked as <strong>Cancelled / Not Taken</strong>. Student attendance totals and held lecture counts will not be affected.
          </div>
        )}
        <div className="mb-4">
          <input
            className="w-full max-w-sm px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#101625] text-slate-900 dark:text-white placeholder:text-slate-400"
            aria-label="Search attendance roster"
            placeholder="Search by student or roll number"
            value={query}
            onChange={event => setQuery(event.target.value)}
          />
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>STUDENT</th>
                <th>ROLL NO</th>
                <th>TO DATE</th>
                <th>SESSION STATUS</th>
              </tr>
            </thead>
            <tbody>
              {filteredRoster
                .filter(student => (student.name + ' ' + displayRoll(student) + ' ' + student.id).toLowerCase().includes(query.toLowerCase()))
                .map(student => {
                  const row = student.subjects.find(item => item.subject === subject);
                  const attPct = row?.attendancePercent ?? 0;
                  const isPresent = record[student.id];
                  return (
                    <tr key={student.id}>
                      <td>{person(student)}</td>
                      <td>
                        <RollNoCell student={student} onSaved={onRefresh} notify={notify} />
                      </td>
                      <td className={`text-xs font-mono ${attPct < 75 ? 'text-rose-600 font-bold' : ''}`}>
                        {pct(attPct)}
                      </td>
                      <td>
                        <div className="inline-flex items-center bg-slate-100 dark:bg-white/10 p-0.5 rounded-lg text-xs">
                          <button
                            type="button"
                            disabled={sessionStatus === 'cancelled'}
                            onClick={() => setRecord({ ...record, [student.id]: true })}
                            className={`px-2.5 py-1 rounded-md font-semibold transition-all disabled:opacity-40 ${
                              isPresent === true
                                ? 'bg-emerald-600 text-white shadow-2xs'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                            }`}
                          >
                            Present
                          </button>
                          <button
                            type="button"
                            disabled={sessionStatus === 'cancelled'}
                            onClick={() => setRecord({ ...record, [student.id]: false })}
                            className={`px-2.5 py-1 rounded-md font-semibold transition-all disabled:opacity-40 ${
                              isPresent === false
                                ? 'bg-rose-600 text-white shadow-2xs'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                            }`}
                          >
                            Absent
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

export function MarksEntry({
  resources,
  saving,
  notify,
  onDirtyChange,
  classes = [],
  courses = []
}: {
  resources: AcademicResources;
  saving: boolean;
  notify: (msg: string) => void;
  onDirtyChange: (dirty: boolean) => void;
  classes?: string[];
  courses?: TeacherCourse[];
}) {
  const [selectedClass, setSelectedClass] = useState('All classes');
  const classSubjects =
    selectedClass === 'All classes'
      ? resources.data.teachableSubjects
      : Array.from(
          new Set(
            courses
              .filter(c => normClass(c.className) === normClass(selectedClass))
              .map(c => c.subject)
              .filter(s => resources.data.teachableSubjects.includes(s))
          )
        );
  const subjectOptions = classSubjects.length ? classSubjects : resources.data.teachableSubjects;
  const [subject, setSubject] = useState(subjectOptions[0] ?? resources.data.teachableSubjects[0]);
  const [kind, setKind] = useState<string>(assessmentKinds[1]);
  const [query, setQuery] = useState('');
  const [drafts, setDrafts] = useState<Record<string, Assessment>>({});
  const [showNewTest, setShowNewTest] = useState(false);
  const [newTestKind, setNewTestKind] = useState('');
  const [newTestMax, setNewTestMax] = useState(20);
  const [newTestPublished, setNewTestPublished] = useState(false);

  const matchingAssessments = resources.assessments.filter(item =>
    item.subject === subject &&
    (selectedClass === 'All classes' || normClass(item.className) === normClass(selectedClass))
  );
  const kindOptions = Array.from(
    new Set([
      ...matchingAssessments.map(a => a.kind),
      ...resources.assessments.filter(a => a.subject === subject).map(a => a.kind),
      ...assessmentKinds
    ])
  );

  useEffect(() => {
    if (subjectOptions.length && !subjectOptions.includes(subject)) {
      setSubject(subjectOptions[0]);
    }
  }, [selectedClass, subjectOptions.join(',')]);

  useEffect(() => {
    if (kindOptions.length && !kindOptions.includes(kind)) {
      setKind(kindOptions[0]);
    }
  }, [subject, selectedClass, kindOptions.join(',')]);

  const classOptions = uniqueClassOptions(classes, [
    ...resources.data.students.map(s => s.className),
    ...resources.assessments.map(a => a.className)
  ]);
  const filteredStudents =
    selectedClass === 'All classes'
      ? resources.data.students
      : resources.data.students.filter(student => normClass(student.className) === normClass(selectedClass));

  const saved = (selectedClass === 'All classes'
    ? resources.assessments.find(item => item.subject === subject && item.kind === kind)
    : resources.assessments.find(
        item => item.subject === subject && item.kind === kind && normClass(item.className) === normClass(selectedClass)
      ) ?? resources.assessments.find(item => item.subject === subject && item.kind === kind))!;
  const draft = drafts[saved?.id] ?? saved;
  const maxScore = Number(draft?.maxScore ?? saved?.maxScore ?? 50);

  const dirty =
    draft && saved
      ? draft.published !== saved.published ||
        Number(draft.maxScore ?? 50) !== Number(saved.maxScore ?? 50) ||
        resources.data.students.some(student => draft.scores[student.id] !== saved.scores[student.id])
      : false;

  const anyDirty = Object.entries(drafts).some(([id, value]) => {
    const original = resources.assessments.find(item => item.id === id);
    return (
      original &&
      (value.published !== original.published ||
        Number(value.maxScore ?? 50) !== Number(original.maxScore ?? 50) ||
        resources.data.students.some(student => value.scores[student.id] !== original.scores[student.id]))
    );
  });

  useEffect(() => {
    onDirtyChange(anyDirty);
    return () => onDirtyChange(false);
  }, [anyDirty, onDirtyChange]);

  const graded = draft
    ? filteredStudents.filter(student => draft.scores[student.id] !== null && draft.scores[student.id] !== undefined)
    : [];
  const change = (value: Partial<Assessment>) => {
    if (!saved || !draft) return;
    setDrafts(current => ({ ...current, [saved.id]: { ...draft, ...value } }));
  };

  const createCustomTest = () => {
    const trimmed = newTestKind.trim();
    if (!trimmed) {
      notify('Enter a test or quiz name.');
      return;
    }
    if (!Number.isFinite(newTestMax) || newTestMax < 1 || newTestMax > 500) {
      notify('Maximum marks must be between 1 and 500.');
      return;
    }
    const targetClass =
      selectedClass === 'All classes'
        ? courses.find(c => c.subject === subject)?.className || resources.data.students[0]?.className || 'CS2A'
        : selectedClass;
    const exists = resources.assessments.some(
      a => a.subject === subject && normClass(a.className) === normClass(targetClass) && a.kind.toLowerCase() === trimmed.toLowerCase()
    );
    if (exists) {
      notify(`"${trimmed}" already exists for ${subject} (${targetClass}).`);
      return;
    }
    const slug = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'test';
    const created: Assessment = {
      id: `marks-${slug(subject)}-${slug(trimmed)}-${Date.now().toString(36)}`,
      subject,
      className: targetClass.replace(/\s+/g, ''),
      kind: trimmed,
      maxScore: newTestMax,
      published: newTestPublished,
      scores: Object.fromEntries(resources.data.students.map(s => [s.id, null]))
    };
    resources.setAssessments(current => [...current, created]);
    setKind(trimmed);
    setNewTestKind('');
    setShowNewTest(false);
    notify(`Created "${trimmed}" (Max ${newTestMax} marks). Enter scores and click Save scores.`);
  };

  return (
    <div className="space-y-6">
      <Heading
        eyebrow="STUDENT MARKS ENTRY"
        title="Make every result count."
        subtitle="Create tests or quizzes with custom maximum marks and control visibility."
        action={<Badge tone="purple">{selectedClass === 'All classes' ? 'All classes' : selectedClass}</Badge>}
      />

      <div className="space-y-3 p-2.5 bg-slate-100/60 dark:bg-white/5 rounded-2xl border border-slate-200/60 dark:border-white/10">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-wrap">
            <Select label="Class section" value={selectedClass} onChange={setSelectedClass} options={classOptions} />
            <Select label="Subject" value={subject} onChange={setSubject} options={subjectOptions} />
            <Select label="Assessment" value={kind} onChange={setKind} options={kindOptions} />
            <button
              type="button"
              onClick={() => setShowNewTest(v => !v)}
              className="px-3 py-1.5 rounded-xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/70 dark:bg-indigo-950/40 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition-colors"
            >
              + New Test / Quiz
            </button>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            {draft && (
              <>
                <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                  <span>Max</span>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={maxScore}
                    aria-label="Maximum marks"
                    onChange={e => change({ maxScore: Math.max(1, Math.min(500, Number(e.target.value) || 1)) })}
                    className="w-16 px-2 py-1 text-xs font-mono font-bold rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#101625] text-slate-900 dark:text-white"
                  />
                </label>
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.published}
                    onChange={event => change({ published: event.target.checked })}
                  />
                  <span>Visible to students</span>
                </label>
              </>
            )}
            {dirty && (
              <button
                type="button"
                onClick={() => saved && setDrafts(current => ({ ...current, [saved.id]: saved }))}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
              >
                Discard changes
              </button>
            )}
            <Magnet padding={8} magnetStrength={2}>
              <button
                onClick={() => {
                  if (!draft) return;
                  resources.setAssessments(current =>
                    current.map(item => (item.id === draft.id ? draft : item))
                  );
                  notify('Assessment changes queued. Published student totals update after the save completes.');
                }}
                disabled={saving || !dirty}
                className="px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs shadow-xs disabled:opacity-50 transition-colors"
              >
                {saving ? 'Saving…' : 'Save scores'}
              </button>
            </Magnet>
          </div>
        </div>

        {showNewTest && (
          <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-200/70 dark:border-white/10">
            <input
              type="text"
              value={newTestKind}
              onChange={e => setNewTestKind(e.target.value)}
              placeholder="Test or Quiz name (e.g. Quiz 1, Lab Viva)"
              className="flex-1 min-w-[200px] px-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#101625] text-slate-900 dark:text-white"
            />
            <label className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300">
              <span>Max marks:</span>
              <input
                type="number"
                min={1}
                max={500}
                value={newTestMax}
                onChange={e => setNewTestMax(Number(e.target.value) || 1)}
                className="w-20 px-2.5 py-1.5 text-xs font-mono rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#101625] text-slate-900 dark:text-white"
              />
            </label>
            <label className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={newTestPublished}
                onChange={e => setNewTestPublished(e.target.checked)}
              />
              <span>Publish</span>
            </label>
            <button
              type="button"
              onClick={createCustomTest}
              className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
            >
              Create test
            </button>
            <button
              type="button"
              onClick={() => setShowNewTest(false)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs text-slate-600 dark:text-slate-300"
            >
              Cancel
            </button>
          </div>
        )}
      </div>

      <Panel
        title={`${subject} · ${kind}`}
        subtitle={`${graded.length} / ${filteredStudents.length} students graded · Maximum ${maxScore} marks`}
        action={
          <Badge tone={dirty ? 'amber' : 'green'}>
            {saving ? 'Saving…' : dirty ? 'Unsaved changes' : 'Saved in database'}
          </Badge>
        }
      >
        <div className="mb-4">
          <input
            className="w-full max-w-sm px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#101625] text-slate-900 dark:text-white placeholder:text-slate-400"
            aria-label="Search marks roster"
            placeholder="Search by name or roll number"
            value={query}
            onChange={event => setQuery(event.target.value)}
          />
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>STUDENT</th>
                <th>ROLL NO</th>
                <th>EARNED / {maxScore}</th>
                <th>PERCENTAGE</th>
                <th>GRADE</th>
              </tr>
            </thead>
            <tbody>
              {filteredStudents
                .filter(student => (student.name + ' ' + displayRoll(student) + ' ' + student.id).toLowerCase().includes(query.toLowerCase()))
                .map(student => {
                  const value = draft?.scores[student.id] ?? null;
                  const percentage = value === null ? null : (value / maxScore) * 100;
                  return (
                    <tr key={student.id}>
                      <td>{person(student)}</td>
                      <td className="text-xs font-mono">{displayRoll(student)}</td>
                      <td>
                        <input
                          type="number"
                          className="w-20 px-2 py-1 text-xs font-mono font-bold"
                          min={0}
                          max={maxScore}
                          step="any"
                          aria-label={'Score for ' + student.name}
                          value={value ?? ''}
                          onChange={event =>
                            change({
                              scores: {
                                ...(draft?.scores ?? {}),
                                [student.id]: event.target.value === '' ? null : Number(event.target.value)
                              }
                            })
                          }
                        />
                      </td>
                      <td className="text-xs font-mono">{pct(percentage)}</td>
                      <td>
                        <Badge tone={percentage !== null && percentage < 50 ? 'red' : 'green'}>
                          {gradeFor(percentage)}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

export function ClassOverview({
  resources,
  exportReport,
  classes = [],
  onAssignSupport,
  onRefresh,
  notify
}: {
  resources: AcademicResources;
  exportReport: () => void;
  classes?: string[];
  onAssignSupport?: (student: AcademicStudent) => void;
  onRefresh?: () => void;
  notify?: (msg: string) => void;
}) {
  const [selectedClass, setSelectedClass] = useState('All classes');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('All students');
  const [sort, setSort] = useState('Roll number');
  const [misconceptions, setMisconceptions] = useState<ClassMisconception[]>([]);
  const [interventions, setInterventions] = useState<TeacherIntervention[]>([]);
  const [newIntStudent, setNewIntStudent] = useState(resources.data.students[0]?.id ?? '');
  const [newIntSubject, setNewIntSubject] = useState(resources.data.teachableSubjects[0] ?? subjects[0]);
  const [newIntNote, setNewIntNote] = useState('');
  const [newIntDate, setNewIntDate] = useState(getIsoDate(3));
  const [cfgMaxScore, setCfgMaxScore] = useState(resources.data.config?.maxScore ?? 50);
  const [cfgAttThreshold, setCfgAttThreshold] = useState(resources.data.config?.attendanceThreshold ?? 75);
  const [cfgCredits, setCfgCredits] = useState(resources.data.config?.creditsPerSubject ?? 4);
  const [savingCfg, setSavingCfg] = useState(false);

  useEffect(() => {
    let active = true;
    void fetchClassMisconceptions()
      .then(list => {
        if (active) setMisconceptions(list);
      })
      .catch(() => {});
    void fetchInterventions()
      .then(list => {
        if (active) setInterventions(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const classOptions = uniqueClassOptions(
    classes,
    resources.data.students.map(s => s.className)
  );

  const students =
    selectedClass === 'All classes'
      ? resources.data.students
      : resources.data.students.filter(s => normClass(s.className) === normClass(selectedClass));
  const earned = sum(students.map(s => s.totalEarned));
  const possible = sum(students.map(s => s.totalPossible));
  const attended = sum(students.map(s => s.attended));
  const held = sum(students.map(s => s.held));
  const atRisk = students.filter(s => s.subjects.some(row => row.attendancePercent < 75));

  let rows = students.filter(
    s =>
      (s.name + ' ' + displayRoll(s) + ' ' + s.id).toLowerCase().includes(query.toLowerCase()) &&
      (filter !== 'Needs support' || s.subjects.some(row => row.attendancePercent < 75))
  );

  if (sort === 'Average') {
    rows = [...rows].sort((a, b) => (b.semesterAverage ?? -1) - (a.semesterAverage ?? -1));
  }

  return (
    <div className="space-y-6">
      <Heading
        eyebrow="CLASS OVERVIEW"
        title="A clearer picture of your class."
        subtitle="Calculated academic progress and attendance across your classes."
        action={
          <div className="flex items-center gap-3">
            <Select label="Class section" value={selectedClass} onChange={setSelectedClass} options={classOptions} />
            <Magnet padding={10} magnetStrength={2}>
              <button
                onClick={exportReport}
                className="px-4 py-2 rounded-xl bg-white dark:bg-[#101625] border border-slate-200/80 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5 text-xs font-semibold text-slate-700 dark:text-slate-300 shadow-2xs transition-all flex items-center gap-1.5"
              >
                <Download size={13} />
                <span>Export report</span>
              </button>
            </Magnet>
          </div>
        }
      />

      <Metrics
        items={[
          {
            label: 'Class average',
            value: pct(possible ? (earned / possible) * 100 : null),
            note: 'Available published scores',
            icon: 'ChartNoAxesCombined1',
            tone: 'muted'
          },
          {
            label: 'Overall attendance',
            value: pct(held ? (attended / held) * 100 : 0),
            note: 'Historical totals plus saved sessions',
            icon: 'CalendarCheck',
            tone: 'muted'
          },
          {
            label: 'Scoring above 75%',
            value: students.filter(s => (s.semesterAverage ?? 0) >= 75).length + ' / ' + students.length,
            note: 'Current published average',
            icon: 'CircleCheck',
            tone: 'muted'
          },
          {
            label: 'Attendance alerts',
            value: String(atRisk.length).padStart(2, '0'),
            note: 'Below 75% in at least 1 subject',
            icon: 'Clock',
            tone: atRisk.length ? 'amber-text' : 'muted'
          }
        ]}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7">
          <Panel title="Academic performance" subtitle="Published assessment averages">
            <AcademicChart students={students} />
          </Panel>
        </div>

        <div className="lg:col-span-5">
          <Panel title="Subject averages" subtitle="Available published scores">
            <div className="space-y-3">
              {Array.from(
                new Set(
                  resources.data.teachableSubjects.length || students.some(s => s.subjects.length)
                    ? [
                        ...resources.data.teachableSubjects,
                        ...students.flatMap(s => s.subjects.map(r => r.subject))
                      ]
                    : subjects
                )
              ).map(subj => {
                const records = students.flatMap(s => s.subjects.filter(row => row.subject === subj));
                const outOf = sum(records.map(row => row.maximum));
                const average = outOf ? (sum(records.map(row => row.total)) / outOf) * 100 : null;
                return (
                  <div key={subj} className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span className="text-slate-700 dark:text-slate-300">{subj}</span>
                      <strong className="text-slate-900 dark:text-white font-mono">{pct(average)}</strong>
                    </div>
                    <div className="w-full h-1.5 bg-slate-200 dark:bg-white/10 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-indigo-600 dark:bg-indigo-400 rounded-full transition-all duration-300"
                        style={{ width: `${average ?? 0}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </Panel>
        </div>
      </div>

      <Panel
        title="Student roster"
        subtitle={`${students.length} enrolled students · ${selectedClass === 'All classes' ? 'All classes' : selectedClass}`}
        action={
          <button
            className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
            onClick={() => setFilter(filter === 'Needs support' ? 'All students' : 'Needs support')}
          >
            {filter === 'Needs support' ? 'Show all students →' : 'View attendance alerts →'}
          </button>
        }
      >
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 mb-4">
          <div className="relative flex-1 max-w-sm">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              aria-label="Search class roster"
              placeholder="Search by name or roll number"
              value={query}
              onChange={e => setQuery(e.target.value)}
              className="w-full pl-8 text-xs"
            />
          </div>
          <div className="flex items-center gap-2">
            <Select value={filter} onChange={setFilter} options={['All students', 'Needs support']} label="Student status" />
            <Select value={sort} onChange={setSort} options={['Roll number', 'Average']} label="Sort students" />
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {['STUDENT', 'CLASS', 'ROLL NO.', 'AVERAGE', 'ATTENDANCE', 'RISK STATUS', ...(onAssignSupport ? ['INTERVENTION'] : [])].map(x => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(s => {
                const attThresh = resources.data.config?.attendanceThreshold ?? 75;
                const lowAtt = s.subjects.some(row => row.attendancePercent < attThresh);
                const lowAvg = s.semesterAverage !== null && s.semesterAverage < 65;
                const riskLevel = lowAtt && lowAvg ? 'High risk' : lowAtt || lowAvg ? 'Needs support' : 'On track';
                return (
                  <tr key={s.id}>
                    <td>{person(s)}</td>
                    <td>
                      <ClassCell student={s} classChoices={classOptions} onSaved={onRefresh} notify={notify} />
                    </td>
                    <td>
                      <RollNoCell student={s} onSaved={onRefresh} notify={notify} />
                    </td>
                    <td className="text-xs font-mono">{pct(s.semesterAverage)}</td>
                    <td className="text-xs font-mono">{pct(s.attendancePercent)}</td>
                    <td>
                      <Badge tone={riskLevel === 'High risk' ? 'red' : riskLevel === 'Needs support' ? 'amber' : 'green'}>
                        {riskLevel}
                      </Badge>
                    </td>
                    {onAssignSupport && (
                      <td>
                        {riskLevel !== 'On track' ? (
                          <button
                            type="button"
                            onClick={() => onAssignSupport(s)}
                            className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[11px] font-semibold hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors"
                          >
                            Assign support
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">—</span>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!rows.length && (
          <p className="text-center py-6 text-xs text-slate-400 dark:text-slate-500">No students match your search.</p>
        )}
      </Panel>

      {/* Class Misconception Map & Intervention Tracking */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5">
          <Panel
            title="Class misconception map"
            subtitle="Topics with lowest micro-quiz mastery across students"
            action={<Badge tone="amber">{misconceptions.length} topics</Badge>}
          >
            {misconceptions.length === 0 ? (
              <p className="text-xs text-slate-400 dark:text-slate-500 py-6 text-center">
                No student concept-drill attempts recorded yet.
              </p>
            ) : (
              <div className="space-y-3">
                {misconceptions.slice(0, 6).map(m => (
                  <div key={`${m.subject}-${m.topic}`} className="p-3 rounded-xl border border-slate-100 dark:border-white/10 bg-slate-50/50 dark:bg-[#0c111d] space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <strong className="font-semibold text-slate-900 dark:text-white truncate">{m.topic}</strong>
                      <Badge tone={m.avgPercent < 60 ? 'red' : m.avgPercent < 75 ? 'amber' : 'green'}>
                        {m.avgPercent}% avg
                      </Badge>
                    </div>
                    <div className="h-1.5 w-full bg-slate-200 dark:bg-white/10 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${m.avgPercent < 60 ? 'bg-rose-500' : m.avgPercent < 75 ? 'bg-amber-500' : 'bg-emerald-500'}`}
                        style={{ width: `${m.avgPercent}%` }}
                      />
                    </div>
                    <small className="block text-[10px] text-slate-500 dark:text-slate-400">
                      {m.subject} · {m.strugglingCount} student(s) below 75% · {m.attempts} attempt(s)
                    </small>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>

        <div className="lg:col-span-7">
          <Panel
            title="Intervention tracking"
            subtitle="Log check-ins, follow-up dates, and support outcomes"
            action={<Badge tone="purple">{interventions.length} check-ins</Badge>}
          >
            <form
              onSubmit={async e => {
                e.preventDefault();
                if (!newIntStudent || !newIntNote.trim()) return;
                try {
                  const created = await createIntervention({
                    studentId: newIntStudent,
                    subject: newIntSubject,
                    note: newIntNote.trim(),
                    followUpDate: newIntDate
                  });
                  setInterventions(prev => [created, ...prev]);
                  setNewIntNote('');
                  notify?.(`Logged intervention for ${created.studentName}.`);
                } catch (err) {
                  notify?.(err instanceof Error ? err.message : 'Could not log intervention.');
                }
              }}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2 mb-4 p-3 rounded-xl bg-slate-50 dark:bg-[#0c111d] border border-slate-100 dark:border-white/10"
            >
              <div className="sm:col-span-4">
                <div className="relative block w-full">
                  <select
                    aria-label="Intervention student"
                    value={
                      resources.data.students.some(s => s.id === newIntStudent)
                        ? newIntStudent
                        : (resources.data.students[0]?.id ?? '')
                    }
                    onChange={e => setNewIntStudent(e.target.value)}
                    className="appearance-none bg-white dark:bg-[#101625] border border-slate-200/80 dark:border-white/10 rounded-xl px-3.5 py-2 pr-9 text-xs font-medium text-slate-700 dark:text-slate-200 shadow-2xs hover:border-slate-300 dark:hover:border-white/20 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all cursor-pointer w-full"
                  >
                    {resources.data.students.map(s => (
                      <option key={s.id} value={s.id} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">
                        {s.name} ({displayRoll(s)})
                      </option>
                    ))}
                  </select>
                  <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-2.5 pl-1 text-slate-400">
                    <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 20 20">
                      <path d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" />
                    </svg>
                  </div>
                </div>
              </div>
              <div className="sm:col-span-4">
                <Select
                  label="Intervention subject"
                  value={newIntSubject}
                  onChange={setNewIntSubject}
                  options={resources.data.teachableSubjects.length ? resources.data.teachableSubjects : subjects}
                  className="w-full text-xs"
                />
              </div>
              <div className="sm:col-span-4">
                <input
                  type="date"
                  value={newIntDate}
                  onChange={e => setNewIntDate(e.target.value)}
                  className="w-full text-xs"
                  aria-label="Follow-up date"
                />
              </div>
              <div className="sm:col-span-9">
                <input
                  required
                  value={newIntNote}
                  onChange={e => setNewIntNote(e.target.value)}
                  placeholder="Check-in note / action plan..."
                  className="w-full text-xs"
                />
              </div>
              <button
                type="submit"
                className="sm:col-span-3 px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
              >
                Log check-in
              </button>
            </form>

            {interventions.length === 0 ? (
              <p className="text-xs text-slate-400 dark:text-slate-500 py-4 text-center">No student interventions logged yet.</p>
            ) : (
              <div className="space-y-2.5 max-h-72 overflow-y-auto">
                {interventions.map(item => (
                  <div key={item.id} className="p-3 rounded-xl border border-slate-100 dark:border-white/10 bg-white dark:bg-[#101625] space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div>
                        <strong className="text-xs font-semibold text-slate-900 dark:text-white">
                          {item.studentName} ({item.rollNo}) · {item.subject}
                        </strong>
                        <small className="block text-[11px] text-slate-500 dark:text-slate-400">
                          Follow-up: {item.followUpDate} · {item.note}
                        </small>
                      </div>
                      <Select
                        label={`Status for ${item.studentName}`}
                        value={item.status}
                        options={['open', 'checked_in', 'resolved']}
                        onChange={async nextStatus => {
                          try {
                            await updateIntervention(item.id, { status: nextStatus as TeacherIntervention['status'] });
                            setInterventions(prev =>
                              prev.map(x => (x.id === item.id ? { ...x, status: nextStatus as TeacherIntervention['status'] } : x))
                            );
                            notify?.(`Intervention marked ${nextStatus}.`);
                          } catch (err) {
                            notify?.(err instanceof Error ? err.message : 'Update failed.');
                          }
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>
      </div>

      {/* Configurable Academic Rules */}
      <Panel
        title="Academic policy configuration"
        subtitle="Customize max marks per assessment, attendance threshold, and subject credits"
      >
        <form
          onSubmit={async e => {
            e.preventDefault();
            setSavingCfg(true);
            try {
              await updateAcademicConfig({
                maxScore: cfgMaxScore,
                attendanceThreshold: cfgAttThreshold,
                creditsPerSubject: cfgCredits
              });
              notify?.('Academic rules saved. Projections recalculated.');
              onRefresh?.();
            } catch (err) {
              notify?.(err instanceof Error ? err.message : 'Could not update academic config.');
            } finally {
              setSavingCfg(false);
            }
          }}
          className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
        >
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Max marks / test</label>
            <input
              type="number"
              min={10}
              max={500}
              value={cfgMaxScore}
              onChange={e => setCfgMaxScore(Number(e.target.value))}
              className="w-full text-xs font-mono"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Attendance threshold (%)</label>
            <input
              type="number"
              min={50}
              max={95}
              value={cfgAttThreshold}
              onChange={e => setCfgAttThreshold(Number(e.target.value))}
              className="w-full text-xs font-mono"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Credits / subject</label>
            <input
              type="number"
              min={1}
              max={10}
              value={cfgCredits}
              onChange={e => setCfgCredits(Number(e.target.value))}
              className="w-full text-xs font-mono"
            />
          </div>
          <button
            type="submit"
            disabled={savingCfg}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold disabled:opacity-50"
          >
            {savingCfg ? 'Saving…' : 'Apply rules'}
          </button>
        </form>
      </Panel>
    </div>
  );
}
