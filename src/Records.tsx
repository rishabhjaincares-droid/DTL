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
import { updateStudentRollNo, type AcademicResources } from './backend';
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
            value: student.creditsEarned + ' / 20',
            note: 'Fully assessed, passing subjects only',
            icon: 'BookOpen',
            tone: 'muted'
          },
          {
            label: 'Subjects passed',
            value: student.passed + ' / 5',
            note: 'Complete published assessments only',
            icon: 'CircleCheck',
            tone: 'muted'
          }
        ]}
      />

      <Panel
        title="Subject-wise performance"
        subtitle="Semester 4 · Computer Science · CS 2A"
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
  onRefresh
}: {
  resources: AcademicResources;
  saving: boolean;
  notify: (msg: string) => void;
  onDirtyChange: (dirty: boolean) => void;
  classes?: string[];
  onRefresh?: () => void;
}) {
  const roster = resources.data.students;
  const [selectedClass, setSelectedClass] = useState('All classes');
  const [subject, setSubject] = useState(resources.data.teachableSubjects[0]);
  const [date, setDate] = useState(getIsoDate(0));
  const [slot, setSlot] = useState<string>(attendanceSlots[0]);
  const [query, setQuery] = useState('');
  const [drafts, setDrafts] = useState<Record<string, Record<string, boolean | null>>>({});

  const classOptions = uniqueClassOptions(classes, [
    ...roster.map(s => s.className),
    ...resources.attendanceSessions.map(s => s.className)
  ]);
  const filteredRoster =
    selectedClass === 'All classes'
      ? roster
      : roster.filter(student => normClass(student.className) === normClass(selectedClass));

  const id = attendanceSessionId(
    subjects.indexOf(subject),
    date,
    attendanceSlots.indexOf(slot as typeof attendanceSlots[number])
  );
  const saved = resources.attendanceSessions.find(item => item.id === id);
  const empty = Object.fromEntries(roster.map(student => [student.id, null]));
  const record = drafts[id] ?? saved?.records ?? empty;
  const dirty = roster.some(student => record[student.id] !== (saved?.records[student.id] ?? null));
  const anyDirty = Object.entries(drafts).some(([key, values]) =>
    roster.some(
      student =>
        values[student.id] !== (resources.attendanceSessions.find(session => session.id === key)?.records[student.id] ?? null)
    )
  );

  useEffect(() => {
    onDirtyChange(anyDirty);
    return () => onDirtyChange(false);
  }, [anyDirty, onDirtyChange]);

  const present = Object.values(record).filter(value => value === true).length;
  const absent = Object.values(record).filter(value => value === false).length;
  const pending = roster.length - present - absent;
  const setRecord = (value: Record<string, boolean | null>) =>
    setDrafts(current => ({ ...current, [id]: value }));

  const save = () => {
    if (pending) {
      notify('Mark every student before saving.');
      return;
    }
    const session: AttendanceSession = {
      id,
      subject,
      date,
      slot: slot as AttendanceSession['slot'],
      records: record as Record<string, boolean>
    };
    resources.setAttendanceSessions(current =>
      current.some(item => item.id === id) ? current.map(item => (item.id === id ? session : item)) : [...current, session]
    );
    notify('Attendance queued for the database. Student totals update after the save completes.');
  };

  const subjectRows = roster.map(student => student.subjects.find(row => row.subject === subject)!);
  const held = sum(subjectRows.map(row => row.held));
  const attended = sum(subjectRows.map(row => row.attended));

  return (
    <div className="space-y-6">
      <Heading
        eyebrow="CLASSROOM ATTENDANCE"
        title="Mark roll call quickly and accurately."
        subtitle="Record daily sessions to keep semester eligibility logs synced."
      />

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 p-2 bg-slate-100/60 dark:bg-white/5 rounded-2xl border border-slate-200/60 dark:border-white/10">
        <div className="flex items-center gap-3 flex-wrap">
          <Select label="Class section" value={selectedClass} onChange={setSelectedClass} options={classOptions} />
          <Select label="Subject" value={subject} onChange={setSubject} options={resources.data.teachableSubjects} />
          <Select label="Session slot" value={slot} onChange={setSlot} options={[...attendanceSlots]} />
          <input
            type="date"
            value={date}
            min="2026-02-16"
            onChange={e => setDate(e.target.value)}
            className="text-xs px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#101625] text-slate-700 dark:text-slate-300"
          />
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setRecord(Object.fromEntries(roster.map(student => [student.id, true])))}
            className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
          >
            Mark all present
          </button>
          <Magnet padding={8} magnetStrength={2}>
            <button
              onClick={save}
              disabled={saving || !dirty}
              className="px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs shadow-xs disabled:opacity-50 transition-colors"
            >
              {saving ? 'Saving…' : 'Save session'}
            </button>
          </Magnet>
        </div>
      </div>

      <Panel
        title={`${subject} · ${slot}`}
        subtitle={`${dateLabel(date)} · ${selectedClass} · ${filteredRoster.filter(s => record[s.id] === true).length} / ${filteredRoster.length} students present`}
        action={
          <Badge tone={dirty || pending ? 'amber' : 'green'}>
            {saving ? 'Saving…' : dirty ? 'Draft · Unsaved changes' : saved ? 'Saved in database' : 'Not recorded'}
          </Badge>
        }
      >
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
                            onClick={() => setRecord({ ...record, [student.id]: true })}
                            className={`px-2.5 py-1 rounded-md font-semibold transition-all ${
                              isPresent === true
                                ? 'bg-emerald-600 text-white shadow-2xs'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                            }`}
                          >
                            Present
                          </button>
                          <button
                            type="button"
                            onClick={() => setRecord({ ...record, [student.id]: false })}
                            className={`px-2.5 py-1 rounded-md font-semibold transition-all ${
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
  classes = []
}: {
  resources: AcademicResources;
  saving: boolean;
  notify: (msg: string) => void;
  onDirtyChange: (dirty: boolean) => void;
  classes?: string[];
}) {
  const [selectedClass, setSelectedClass] = useState('All classes');
  const [subject, setSubject] = useState(resources.data.teachableSubjects[0]);
  const [kind, setKind] = useState<string>(assessmentKinds[1]);
  const [query, setQuery] = useState('');
  const [drafts, setDrafts] = useState<Record<string, Assessment>>({});

  const classOptions = uniqueClassOptions(classes, [
    ...resources.data.students.map(s => s.className),
    ...resources.assessments.map(a => a.className)
  ]);
  const filteredStudents =
    selectedClass === 'All classes'
      ? resources.data.students
      : resources.data.students.filter(student => normClass(student.className) === normClass(selectedClass));

  const saved = resources.assessments.find(item => item.subject === subject && item.kind === kind)!;
  const draft = drafts[saved?.id] ?? saved;

  const dirty =
    draft && saved
      ? draft.published !== saved.published ||
        resources.data.students.some(student => draft.scores[student.id] !== saved.scores[student.id])
      : false;

  const anyDirty = Object.entries(drafts).some(([id, value]) => {
    const original = resources.assessments.find(item => item.id === id);
    return (
      original &&
      (value.published !== original.published ||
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

  return (
    <div className="space-y-6">
      <Heading
        eyebrow="STUDENT MARKS ENTRY"
        title="Make every result count."
        subtitle="Save class scores and control which assessments students can see."
        action={<Badge tone="purple">{selectedClass === 'All classes' ? 'All classes' : selectedClass}</Badge>}
      />

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 p-2 bg-slate-100/60 dark:bg-white/5 rounded-2xl border border-slate-200/60 dark:border-white/10">
        <div className="flex items-center gap-3 flex-wrap">
          <Select label="Class section" value={selectedClass} onChange={setSelectedClass} options={classOptions} />
          <Select label="Subject" value={subject} onChange={setSubject} options={resources.data.teachableSubjects} />
          <Select label="Assessment" value={kind} onChange={setKind} options={[...assessmentKinds]} />
        </div>

        <div className="flex items-center gap-3">
          {draft && (
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.published}
                onChange={event => change({ published: event.target.checked })}
              />
              <span>Visible to students</span>
            </label>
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

      <Panel
        title={`${subject} · ${kind}`}
        subtitle={`${graded.length} / ${filteredStudents.length} students graded · Maximum 50 marks`}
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
                <th>EARNED / 50</th>
                <th>PERCENTAGE</th>
                <th>GRADE</th>
              </tr>
            </thead>
            <tbody>
              {filteredStudents
                .filter(student => (student.name + ' ' + displayRoll(student) + ' ' + student.id).toLowerCase().includes(query.toLowerCase()))
                .map(student => {
                  const value = draft?.scores[student.id] ?? null;
                  const percentage = value === null ? null : (value / 50) * 100;
                  return (
                    <tr key={student.id}>
                      <td>{person(student)}</td>
                      <td className="text-xs font-mono">{displayRoll(student)}</td>
                      <td>
                        <input
                          type="number"
                          className="w-20 px-2 py-1 text-xs font-mono font-bold"
                          min={0}
                          max={50}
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
              {subjects.map(subj => {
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
                {['STUDENT', 'ROLL NO.', 'AVERAGE', 'ATTENDANCE', 'RISK STATUS', ...(onAssignSupport ? ['INTERVENTION'] : [])].map(x => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(s => {
                const lowAtt = s.subjects.some(row => row.attendancePercent < 75);
                const lowAvg = s.semesterAverage !== null && s.semesterAverage < 65;
                const riskLevel = lowAtt && lowAvg ? 'High risk' : lowAtt || lowAvg ? 'Needs support' : 'On track';
                return (
                  <tr key={s.id}>
                    <td>{person(s)}</td>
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
    </div>
  );
}
