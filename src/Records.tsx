import { useEffect, useState } from 'react';
import { dateLabel, downloadText, subjects } from './data';
import {
  assessmentKinds,
  attendanceSlots,
  attendanceSessionId,
  gradeFor,
  type AcademicStudent,
  type AttendanceSession,
  type Assessment
} from './academic-data';
import type { AcademicResources } from './backend';
import { Badge, Heading, Metrics, Panel, Select, Magnet, useTheme } from './ui';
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
  AlertTriangle
} from 'lucide-react';

const pct = (n: number | null) => (n === null ? '—' : n.toFixed(1) + '%');
const sum = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0);

const person = (student: AcademicStudent) => (
  <div className="flex items-center gap-3">
    <span className="w-8 h-8 rounded-full bg-indigo-50 text-indigo-700 font-bold text-xs flex items-center justify-center shrink-0">
    <span className="w-8 h-8 rounded-full bg-indigo-50 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 font-bold text-xs flex items-center justify-center shrink-0">
      {student.initials}
    </span>
    <div>
      <strong className="block text-xs font-semibold text-slate-900">{student.name}</strong>
      <small className="block text-[11px] text-slate-500">{student.id} · CS 2A</small>
      <strong className="block text-xs font-semibold text-slate-900 dark:text-white">{student.name}</strong>
      <small className="block text-[11px] text-slate-500 dark:text-slate-400">{student.id} · CS 2A</small>
    </div>
  </div>
);

export function AcademicChart({ students }: { students: AcademicStudent[] }) {
  return (
    <div className="py-4 space-y-3" aria-label="Published assessment averages">
      <div className="flex items-end justify-around gap-4 h-48 px-4 pt-6 bg-slate-50/60 rounded-2xl border border-slate-100">
      <div className="flex items-end justify-around gap-4 h-48 px-4 pt-6 bg-slate-50/60 dark:bg-white/5 rounded-2xl border border-slate-100 dark:border-white/5">
        {assessmentKinds.map((kind, index) => {
          const scores = students
            .flatMap(student => student.subjects.map(subject => subject.scores[index]))
            .filter((n): n is number => n !== null);
          const average = scores.length ? (sum(scores) / scores.length / 50) * 100 : null;
          return (
            <div className="flex flex-col items-center gap-2 flex-1 max-w-[90px]" key={kind}>
              <strong className="text-xs font-bold text-indigo-600 font-mono">{pct(average)}</strong>
              <div className="w-full h-32 bg-slate-200/80 rounded-xl overflow-hidden flex items-end">
              <strong className="text-xs font-bold text-indigo-600 dark:text-indigo-400 font-mono">{pct(average)}</strong>
              <div className="w-full h-32 bg-slate-200/80 dark:bg-slate-800 rounded-xl overflow-hidden flex items-end">
                <div
                  className="w-full bg-gradient-to-t from-indigo-600 to-indigo-500 rounded-t-xl transition-all duration-500"
                  className="w-full bg-gradient-to-t from-indigo-600 to-indigo-500 dark:from-indigo-500 dark:to-indigo-400 rounded-t-xl transition-all duration-500"
                  style={{ height: `${average ?? 0}%` }}
                />
              </div>
              <span className="text-[11px] font-medium text-slate-500 text-center truncate w-full">{kind}</span>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 text-center truncate w-full">{kind}</span>
            </div>
          );
        })}
      </div>
      <p className="text-[11px] text-slate-400 text-center">Calculated from available published scores.</p>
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
          <button
            onClick={exportReport}
            className="px-4 py-2 rounded-xl bg-white border border-slate-200/80 hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-2xs transition-all flex items-center gap-1.5"
          >
            <Download size={13} />
            <span>Download report</span>
          </button>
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
            note: 'Based on ' + complete.length + ' assessed subjects',
            icon: 'ChartNoAxesCombined1',
            tone: 'muted'
          },
          {
            label: 'Credits earned',
            value: student.creditsEarned + ' / 20',
            note: 'Passing subjects only',
            icon: 'BookOpen',
            tone: 'muted'
          },
          {
            label: 'Subjects passed',
            value: student.passed + ' / 5',
            note: 'Published assessments only',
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
                {['SUBJECT', 'CREDITS', 'TEST 1 / 50', 'TEST 2 / 50', 'COURSE / 50', 'TOTAL', 'GRADE', 'CHANGE'].map(x => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {student.subjects.map(row => (
                <tr key={row.subject}>
                  <td>
                    <strong className="block text-xs font-semibold text-slate-900">{row.subject}</strong>
                    <small className="text-slate-500">
                    <strong className="block text-xs font-semibold text-slate-900 dark:text-white">{row.subject}</strong>
                    <small className="text-slate-500 dark:text-slate-400">
                      {row.code} · {row.complete ? 'Complete' : 'Partial / unpublished'}
                    </small>
                  </td>
                  <td className="text-xs text-slate-600 font-mono">{row.credits}</td>
                  <td className="text-xs text-slate-600 dark:text-slate-400 font-mono">{row.credits}</td>
                  {row.scores.map((value, i) => (
                    <td key={i} className="text-xs font-mono">
                      {value ?? '—'}
                    </td>
                  ))}
                  <td>
                    <strong className="text-xs font-bold text-slate-900 font-mono">
                    <strong className="text-xs font-bold text-slate-900 dark:text-white font-mono">
                      {row.total} / {row.maximum}
                    </strong>
                  </td>
                  <td>
                    <Badge tone={row.grade === 'F' ? 'red' : 'green'}>{row.grade}</Badge>
                  </td>
                  <td
                    className={`text-xs font-semibold ${
                      row.change === null ? 'text-slate-400' : row.change < 0 ? 'text-rose-600' : 'text-emerald-600'
                      row.change === null ? 'text-slate-400' : row.change < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {row.change === null ? '—' : (row.change < 0 ? '↓ ' : '↑ ') + Math.abs(row.change).toFixed(1) + '%'}
                  </td>
                </tr>
              ))}
              <tr className="total-row">
                <td colSpan={5} className="font-semibold text-xs">
                  Published semester total
                </td>
                <td className="font-bold text-xs font-mono">
                  {student.totalEarned} / {student.totalPossible}
                </td>
                <td colSpan={2} className="font-bold text-xs text-indigo-700 font-mono">
                <td colSpan={2} className="font-bold text-xs text-indigo-700 dark:text-indigo-300 font-mono">
                  {pct(student.semesterAverage)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="text-[11px] text-slate-400 mt-4 leading-normal">
        <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-4 leading-normal">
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
            <div className="space-y-2.5">
              {['A+', 'A', 'B+', 'B', 'C', 'F'].map(grade => {
                const count = student.subjects.filter(row => row.grade === grade).length;
                return count ? (
                  <div
                    key={grade}
                    className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100"
                    className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-100 dark:border-white/5"
                  >
                    <Badge tone={grade === 'F' ? 'red' : 'green'}>{grade}</Badge>
                    <strong className="text-xs text-slate-700">
                    <strong className="text-xs text-slate-700 dark:text-slate-300">
                      {count} {count === 1 ? 'subject' : 'subjects'}
                    </strong>
                  </div>
                ) : null;
              })}
            </div>
            <p className="text-[11px] text-slate-400 mt-4 leading-normal">
            <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-4 leading-normal">
              Demo grade scale: A+ ≥90 · A ≥80 · B+ ≥70 · B ≥60 · C ≥50. Grade points: 10, 9, 8, 7, 6; below 50 earns 0.
            </p>
          </Panel>
        </div>
      </div>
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
          <button
            onClick={exportReport}
            className="px-4 py-2 rounded-xl bg-white border border-slate-200/80 hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-2xs transition-all flex items-center gap-1.5"
          >
            <Download size={13} />
            <span>Download record</span>
          </button>
          <Magnet padding={10} magnetStrength={2}>
            <button
              onClick={exportReport}
              className="px-4 py-2 rounded-xl bg-white dark:bg-[#101625] border border-slate-200/80 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5 text-xs font-semibold text-slate-700 dark:text-slate-300 shadow-2xs transition-all flex items-center gap-1.5"
            >
              <Download size={13} />
              <span>Download record</span>
            </button>
          </Magnet>
        }
      />

      <Metrics
        items={[
          {
            label: 'Overall attendance',
            value: pct(student.attendancePercent),
            note: 'Calculated from saved class records',
            icon: 'CalendarCheck1',
            tone: 'muted'
          },
          {
            label: 'Classes attended',
            value: student.attended + ' / ' + student.held,
            note: 'Across 5 subjects this semester',
            icon: 'BookOpen',
            tone: 'muted'
          },
          {
            label: 'Subjects above 75%',
            value: 5 - risk.length + ' / 5',
            note: risk.length ? risk.length + ' subjects need attention' : 'All subjects are on track',
            icon: 'CircleCheck',
            tone: risk.length ? 'amber-text' : 'green-text'
          },
          {
            label: 'Recovery goal',
            value: recovery ? recovery.recovery + ' classes' : 'On track',
            note: recovery?.subject ?? 'Keep attending regularly',
            icon: 'CalendarDays',
            tone: 'muted'
          }
        ]}
      />

      <Panel
        title="Subject-wise attendance"
        subtitle="Semester 4 · Minimum required: 75%"
        action={<Badge tone="green">Database records</Badge>}
      >
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {['SUBJECT', 'ATTENDED / HELD', 'ATTENDANCE', 'STATUS', 'RECOMMENDATION'].map(x => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {student.subjects.map(row => (
                <tr key={row.subject}>
                  <td>
                    <strong className="block text-xs font-semibold text-slate-900">{row.subject}</strong>
                    <strong className="block text-xs font-semibold text-slate-900 dark:text-white">{row.subject}</strong>
                  </td>
                  <td className="text-xs text-slate-600 font-mono">
                  <td className="text-xs text-slate-600 dark:text-slate-400 font-mono">
                    {row.attended} / {row.held}
                  </td>
                  <td>
                    <div className="space-y-1.5 w-32">
                      <strong
                        className={`text-xs font-bold font-mono ${
                          row.attendancePercent < 75 ? 'text-rose-600' : 'text-slate-900'
                          row.attendancePercent < 75 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {pct(row.attendancePercent)}
                      </strong>
                      <div className="h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
                      <div className="h-1.5 w-full bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            row.attendancePercent < 75 ? 'bg-rose-500' : 'bg-indigo-600'
                            row.attendancePercent < 75 ? 'bg-rose-500' : 'bg-indigo-600 dark:bg-indigo-500'
                          }`}
                          style={{ width: `${row.attendancePercent}%` }}
                        />
                      </div>
                    </div>
                  </td>
                  <td>
                    <Badge tone={row.attendancePercent < 75 ? 'red' : 'green'}>
                      {row.attendancePercent < 75 ? 'At risk' : 'On track'}
                    </Badge>
                  </td>
                  <td className="text-xs text-slate-600">
                  <td className="text-xs text-slate-600 dark:text-slate-400">
                    {row.attendancePercent < 75
                      ? 'Attend next ' + row.recovery + ' classes to reach 75%'
                      : 'Can miss ' + row.skippable + ' classes safely'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7">
          <Panel
            title="Recent attendance"
            subtitle="Sessions recorded after historical baseline"
            action={
              <button
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-1"
                className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
                onClick={() => setAll(!all)}
              >
                <span>{all ? 'Show recent' : 'View full history'}</span>
                <ArrowRight size={13} />
              </button>
            }
          >
            {student.history.length ? (
              <div className="space-y-2.5">
                {student.history.slice(0, all ? 100 : 7).map(item => (
                  <div
                    key={item.date + item.subject + item.slot}
                    className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100"
                    className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-100 dark:border-white/5"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`w-6 h-6 rounded-full flex items-center justify-center font-bold text-xs ${
                          item.present ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'
                          item.present
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400'
                            : 'bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {item.present ? '✓' : '×'}
                      </span>
                      <div>
                        <strong className="block text-xs font-semibold text-slate-900">{item.subject}</strong>
                        <small className="block text-[11px] text-slate-500">{item.slot}</small>
                        <strong className="block text-xs font-semibold text-slate-900 dark:text-white">{item.subject}</strong>
                        <small className="block text-[11px] text-slate-500 dark:text-slate-400">{item.slot}</small>
                      </div>
                    </div>
                    <span className="text-xs font-mono text-slate-500">{dateLabel(item.date)}</span>
                    <span className="text-xs font-mono text-slate-500 dark:text-slate-400">{dateLabel(item.date)}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-center py-8 text-xs text-slate-400">
              <p className="text-center py-8 text-xs text-slate-400 dark:text-slate-500">
                Historical counts are loaded. New class records will appear here when a teacher saves attendance.
              </p>
            )}
          </Panel>
        </div>

        <div className="lg:col-span-5">
          <Panel title="Your next best move" subtitle="CALCULATED ATTENDANCE PLAN">
            <div
              className={`p-4 rounded-xl border flex items-start gap-3 ${
                recovery ? 'bg-amber-50/80 border-amber-200 text-amber-900' : 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
                recovery
                  ? 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
                  : 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
              }`}
            >
              <AlertTriangle size={18} className="shrink-0 mt-0.5" />
              <div>
                <strong className="block font-bold text-xs">
                  {recovery ? 'Let’s get ' + recovery.subject + ' back on track' : 'You’re on track in every subject'}
                </strong>
                <p className="text-xs mt-1 leading-relaxed">
                  {recovery
                    ? 'Attend the next ' +
                      recovery.recovery +
                      ' classes to reach at least 75% (' +
                      (recovery.attended + recovery.recovery) +
                      ' of ' +
                      (recovery.held + recovery.recovery) +
                      ' classes).'
                    : 'Keep building a consistent attendance record. You are well above the university attendance requirements.'}
                </p>
              </div>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}

export function AttendanceTracker({
  resources,
  saving,
  notify,
  onDirtyChange
}: {
  resources: AcademicResources;
  saving: boolean;
  notify: (message: string) => void;
  onDirtyChange: (value: boolean) => void;
}) {
  const roster = resources.data.students;
  const [subject, setSubject] = useState(resources.data.teachableSubjects[0]);
  const [date, setDate] = useState('2026-02-16');
  const [slot, setSlot] = useState<string>(attendanceSlots[0]);
  const [query, setQuery] = useState('');
  const [drafts, setDrafts] = useState<Record<string, Record<string, boolean | null>>>({});

  const id = attendanceSessionId(subjects.indexOf(subject), date, attendanceSlots.indexOf(slot as typeof attendanceSlots[number]));
  const saved = resources.attendanceSessions.find(item => item.id === id);
  const empty = Object.fromEntries(roster.map(student => [student.id, null]));
  const record = drafts[id] ?? saved?.records ?? empty;

  const dirty = roster.some(student => record[student.id] !== (saved?.records[student.id] ?? null));
  const anyDirty = Object.entries(drafts).some(([key, values]) =>
    roster.some(
      student => values[student.id] !== (resources.attendanceSessions.find(session => session.id === key)?.records[student.id] ?? null)
    )
  );

  useEffect(() => {
    onDirtyChange(anyDirty);
    return () => onDirtyChange(false);
  }, [anyDirty, onDirtyChange]);

  const present = Object.values(record).filter(value => value === true).length;
  const absent = Object.values(record).filter(value => value === false).length;
  const pending = roster.length - present - absent;
  const setRecord = (value: Record<string, boolean | null>) => setDrafts(current => ({ ...current, [id]: value }));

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
        eyebrow="ATTENDANCE TRACKER"
        title="Every student. Every class."
        subtitle="Record a class session and keep student attendance up to date."
        action={
          <button
            onClick={() =>
              downloadText(
                'attendance-session.csv',
                'Student,Student ID,Subject,Date,Session,Status\n' +
                  roster
                    .map(student => [
                      student.name,
                      student.id,
                      subject,
                      date,
                      slot,
                      saved?.records[student.id] === true ? 'Present' : saved?.records[student.id] === false ? 'Absent' : 'Not recorded'
                    ].join(','))
                    .join('\n')
              )
            }
            className="px-4 py-2 rounded-xl bg-white border border-slate-200/80 hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-2xs transition-all flex items-center gap-1.5"
          >
            <Download size={13} />
            <span>Attendance reports</span>
          </button>
          <Magnet padding={10} magnetStrength={2}>
            <button
              onClick={() =>
                downloadText(
                  'attendance-session.csv',
                  'Student,Student ID,Subject,Date,Session,Status\n' +
                    roster
                      .map(student => [
                        student.name,
                        student.id,
                        subject,
                        date,
                        slot,
                        saved?.records[student.id] === true ? 'Present' : saved?.records[student.id] === false ? 'Absent' : 'Not recorded'
                      ].join(','))
                      .join('\n')
                )
              }
              className="px-4 py-2 rounded-xl bg-white dark:bg-[#101625] border border-slate-200/80 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5 text-xs font-semibold text-slate-700 dark:text-slate-300 shadow-2xs transition-all flex items-center gap-1.5"
            >
              <Download size={13} />
              <span>Attendance reports</span>
            </button>
          </Magnet>
        }
      />

      {/* Filter Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 p-4 rounded-2xl bg-white border border-slate-200/80 shadow-2xs">
        <label className="block text-xs font-semibold text-slate-700">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 p-4 rounded-2xl bg-white dark:bg-[#101625] border border-slate-200/80 dark:border-white/10 shadow-2xs">
        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
          Class
          <input value={'CS 2A · ' + roster.length + ' students'} readOnly className="mt-1.5 w-full bg-slate-50 cursor-default" />
          <input value={'CS 2A · ' + roster.length + ' students'} readOnly className="mt-1.5 w-full bg-slate-50 dark:bg-slate-900 cursor-default" />
        </label>
        <label className="block text-xs font-semibold text-slate-700">
        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
          Subject
          <Select
            label="Attendance subject"
            value={subject}
            onChange={setSubject}
            options={resources.data.teachableSubjects}
            className="mt-1.5 w-full"
          />
        </label>
        <label className="block text-xs font-semibold text-slate-700">
        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
          Date
          <input
            aria-label="Attendance date"
            type="date"
            min="2026-02-16"
            value={date}
            onChange={event => setDate(event.target.value)}
            className="mt-1.5 w-full text-xs"
          />
        </label>
        <label className="block text-xs font-semibold text-slate-700">
        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
          Session
          <Select
            label="Attendance session"
            value={slot}
            onChange={setSlot}
            options={[...attendanceSlots]}
            className="mt-1.5 w-full"
          />
        </label>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Roster Column */}
        <div className="lg:col-span-8">
          <Panel
            title="Class attendance roster"
            subtitle={roster.length + ' students · ' + date + ' · ' + subject}
            action={
              <button
                className="px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 font-semibold text-xs hover:bg-indigo-100 transition-colors"
                className="px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 font-semibold text-xs hover:bg-indigo-100 transition-colors"
                onClick={() => setRecord(Object.fromEntries(roster.map(student => [student.id, true])))}
              >
                Mark all present
              </button>
            }
          >
            <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
              <div className="relative w-full sm:w-64">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  aria-label="Search attendance roster"
                  placeholder="Search student or roll no..."
                  value={query}
                  onChange={event => setQuery(event.target.value)}
                  className="w-full pl-8 py-1.5 text-xs rounded-xl"
                />
              </div>

              <Badge tone={dirty || pending ? 'amber' : 'green'}>
                {saving ? 'Saving…' : dirty ? 'Draft · Unsaved changes' : saved ? 'Saved in database' : 'Not recorded'}
              </Badge>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>STUDENT</th>
                    <th>ROLL NO.</th>
                    <th>TO DATE</th>
                    <th>SESSION STATUS</th>
                  </tr>
                </thead>
                <tbody>
                  {roster
                    .filter(student => (student.name + ' ' + student.id).toLowerCase().includes(query.toLowerCase()))
                    .map(student => {
                      const row = student.subjects.find(item => item.subject === subject)!;
                      return (
                        <tr key={student.id}>
                          <td>{person(student)}</td>
                          <td className="text-xs font-mono text-slate-600">{student.id}</td>
                          <td className="text-xs font-mono text-slate-600 dark:text-slate-400">{student.id}</td>
                          <td
                            className={`text-xs font-mono font-bold ${
                              row.attendancePercent < 75 ? 'text-rose-600' : 'text-slate-900'
                              row.attendancePercent < 75 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'
                            }`}
                          >
                            {pct(row.attendancePercent)}
                          </td>
                          <td>
                            <div className="inline-flex items-center bg-slate-100 p-1 rounded-xl gap-1">
                            <div className="inline-flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl gap-1">
                              <button
                                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                                  record[student.id] === true
                                    ? 'bg-emerald-600 text-white shadow-xs'
                                    : 'text-slate-600 hover:text-slate-900'
                                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                                }`}
                                onClick={() => setRecord({ ...record, [student.id]: true })}
                              >
                                Present
                              </button>
                              <button
                                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                                  record[student.id] === false
                                    ? 'bg-rose-600 text-white shadow-xs'
                                    : 'text-slate-600 hover:text-slate-900'
                                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                                }`}
                                onClick={() => setRecord({ ...record, [student.id]: false })}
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

            <div className="flex items-center justify-between gap-4 mt-5 pt-4 border-t border-slate-100 flex-wrap">
              <small className="text-xs text-slate-500">
            <div className="flex items-center justify-between gap-4 mt-5 pt-4 border-t border-slate-100 dark:border-white/5 flex-wrap">
              <small className="text-xs text-slate-500 dark:text-slate-400">
                {pending} pending · Re-saving this session updates previous attendance.
              </small>
              <div className="flex items-center gap-2">
                {dirty && (
                  <button
                    onClick={() => setRecord(saved?.records ?? empty)}
                    className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                    className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
                  >
                    Discard changes
                  </button>
                )}
                <button
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs disabled:opacity-50 transition-all"
                  disabled={saving || pending > 0 || !date || !dirty}
                  onClick={save}
                >
                  ✓ Save attendance
                </button>
                <Magnet padding={8} magnetStrength={2}>
                  <button
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs disabled:opacity-50 transition-all"
                    disabled={saving || pending > 0 || !date || !dirty}
                    onClick={save}
                  >
                    ✓ Save attendance
                  </button>
                </Magnet>
              </div>
            </div>
          </Panel>
        </div>

        {/* Summary Column */}
        <div className="lg:col-span-4 space-y-6">
          <Panel title="Session summary" subtitle={subject + ' · ' + date}>
            <div className="p-5 rounded-2xl bg-indigo-50/80 text-center border border-indigo-100 space-y-2">
              <strong className="text-3xl font-extrabold text-indigo-700 block font-heading">
            <div className="p-5 rounded-2xl bg-indigo-50/80 dark:bg-indigo-950/40 text-center border border-indigo-100 dark:border-indigo-900/60 space-y-2">
              <strong className="text-3xl font-extrabold text-indigo-700 dark:text-indigo-300 block font-heading">
                {pct(roster.length ? (present / roster.length) * 100 : 0)}
              </strong>
              <p className="text-xs text-indigo-900 font-medium">marked present today</p>
              <div className="h-1.5 w-full bg-indigo-200 rounded-full overflow-hidden mt-3">
              <p className="text-xs text-indigo-900 dark:text-indigo-200 font-medium">marked present today</p>
              <div className="h-1.5 w-full bg-indigo-200 dark:bg-indigo-900 rounded-full overflow-hidden mt-3">
                <div
                  className="h-full bg-indigo-600 rounded-full transition-all duration-300"
                  className="h-full bg-indigo-600 dark:bg-indigo-400 rounded-full transition-all duration-300"
                  style={{ width: `${roster.length ? (present / roster.length) * 100 : 0}%` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 p-3 mt-4 rounded-xl bg-slate-50 border border-slate-100 text-center">
            <div className="grid grid-cols-3 gap-2 p-3 mt-4 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-100 dark:border-white/5 text-center">
              <div>
                <strong className="block text-base font-bold text-emerald-600">{present}</strong>
                <small className="text-[10px] text-slate-500">Present</small>
                <strong className="block text-base font-bold text-emerald-600 dark:text-emerald-400">{present}</strong>
                <small className="text-[10px] text-slate-500 dark:text-slate-400">Present</small>
              </div>
              <div>
                <strong className="block text-base font-bold text-rose-600">{absent}</strong>
                <small className="text-[10px] text-slate-500">Absent</small>
                <strong className="block text-base font-bold text-rose-600 dark:text-rose-400">{absent}</strong>
                <small className="text-[10px] text-slate-500 dark:text-slate-400">Absent</small>
              </div>
              <div>
                <strong className="block text-base font-bold text-slate-700">{pending}</strong>
                <small className="text-[10px] text-slate-500">Pending</small>
                <strong className="block text-base font-bold text-slate-700 dark:text-slate-300">{pending}</strong>
                <small className="text-[10px] text-slate-500 dark:text-slate-400">Pending</small>
              </div>
            </div>
          </Panel>

          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200/80 text-xs text-rose-900 space-y-1">
          <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-800 text-xs text-rose-900 dark:text-rose-200 space-y-1">
            <strong className="font-bold block">
              {
                roster.filter(
                  student =>
                    student.subjects.find(row => row.subject === subject)!.attendancePercent < 75 &&
                    record[student.id] === false
                ).length
              }{' '}
              students need attention
            </strong>
            <p className="text-rose-800/80">Absent students below 75% requirement may need an intervention.</p>
            <p className="text-rose-800/80 dark:text-rose-300/80">Absent students below 75% requirement may need an intervention.</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function MarksEntry({
  resources,
  saving,
  notify,
  onDirtyChange
}: {
  resources: AcademicResources;
  saving: boolean;
  notify: (message: string) => void;
  onDirtyChange: (value: boolean) => void;
}) {
  const [subject, setSubject] = useState(resources.data.teachableSubjects[0]);
  const [kind, setKind] = useState<string>(assessmentKinds[1]);
  const [query, setQuery] = useState('');
  const [drafts, setDrafts] = useState<Record<string, Assessment>>({});

  const saved = resources.assessments.find(item => item.subject === subject && item.kind === kind)!;
  const draft = drafts[saved.id] ?? saved;

  const dirty =
    draft.published !== saved.published ||
    resources.data.students.some(student => draft.scores[student.id] !== saved.scores[student.id]);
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

  const graded = Object.values(draft.scores).filter((n): n is number => n !== null);
  const change = (value: Partial<Assessment>) => setDrafts(current => ({ ...current, [saved.id]: { ...draft, ...value } }));

  return (
    <div className="space-y-6">
      <Heading
        eyebrow="STUDENT MARKS ENTRY"
        title="Make every result count."
        subtitle="Save class scores and control which assessments students can see."
        action={<Badge tone="purple">CS 2A · Semester 4</Badge>}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 p-4 rounded-2xl bg-white border border-slate-200/80 shadow-2xs">
        <label className="block text-xs font-semibold text-slate-700">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 p-4 rounded-2xl bg-white dark:bg-[#101625] border border-slate-200/80 dark:border-white/10 shadow-2xs">
        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
          Class
          <input
            readOnly
            value={'CS 2A · ' + resources.data.students.length + ' students'}
            className="mt-1.5 w-full bg-slate-50 cursor-default"
            className="mt-1.5 w-full bg-slate-50 dark:bg-slate-900 cursor-default"
          />
        </label>
        <label className="block text-xs font-semibold text-slate-700">
        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
          Subject
          <Select
            label="Marks subject"
            value={subject}
            onChange={setSubject}
            options={resources.data.teachableSubjects}
            className="mt-1.5 w-full"
          />
        </label>
        <label className="block text-xs font-semibold text-slate-700">
        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
          Assessment
          <Select label="Marks assessment" value={kind} onChange={setKind} options={[...assessmentKinds]} className="mt-1.5 w-full" />
        </label>
        <label className="block text-xs font-semibold text-slate-700">
        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
          Maximum marks
          <input readOnly value="50" className="mt-1.5 w-full bg-slate-50 cursor-default font-mono" />
          <input readOnly value="50" className="mt-1.5 w-full bg-slate-50 dark:bg-slate-900 cursor-default font-mono" />
        </label>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8">
          <Panel
            title="Student scores"
            subtitle={subject + ' · ' + kind}
            action={
              <Badge tone={dirty ? 'amber' : 'green'}>
                {saving ? 'Saving…' : dirty ? 'Unsaved changes' : 'Saved in database'}
              </Badge>
            }
          >
            <form
              onSubmit={event => {
                event.preventDefault();
                resources.setAssessments(current => current.map(item => (item.id === draft.id ? draft : item)));
                notify('Assessment changes queued. Published student totals update after save completes.');
              }}
              className="space-y-4"
            >
              <div className="relative w-full sm:w-64">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  aria-label="Search marks roster"
                  placeholder="Search name or roll no..."
                  value={query}
                  onChange={event => setQuery(event.target.value)}
                  className="w-full pl-8 py-1.5 text-xs rounded-xl"
                />
              </div>

              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>STUDENT</th>
                      <th>ROLL NO.</th>
                      <th>EARNED / 50</th>
                      <th>PERCENTAGE</th>
                      <th>GRADE</th>
                    </tr>
                  </thead>
                  <tbody>
                    {resources.data.students
                      .filter(student => (student.name + ' ' + student.id).toLowerCase().includes(query.toLowerCase()))
                      .map(student => {
                        const value = draft.scores[student.id];
                        const percentage = value === null ? null : (value / 50) * 100;
                        return (
                          <tr key={student.id}>
                            <td>{person(student)}</td>
                            <td className="text-xs font-mono text-slate-600">{student.id}</td>
                            <td className="text-xs font-mono text-slate-600 dark:text-slate-400">{student.id}</td>
                            <td>
                              <input
                                type="number"
                                min={0}
                                max={50}
                                step="any"
                                aria-label={'Score for ' + student.name}
                                value={value ?? ''}
                                onChange={event =>
                                  change({
                                    scores: {
                                      ...draft.scores,
                                      [student.id]: event.target.value === '' ? null : Number(event.target.value)
                                    }
                                  })
                                }
                                className="w-20 px-2.5 py-1 text-xs font-mono font-bold"
                              />
                            </td>
                            <td className="text-xs font-mono font-semibold">{pct(percentage)}</td>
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

              <label className="flex items-start gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200/70 cursor-pointer">
              <label className="flex items-start gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200/70 dark:border-white/10 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.published}
                  onChange={event => change({ published: event.target.checked })}
                  className="mt-0.5"
                />
                <div>
                  <span className="block text-xs font-bold text-slate-900">Visible to students</span>
                  <small className="block text-[11px] text-slate-500 mt-0.5">
                  <span className="block text-xs font-bold text-slate-900 dark:text-white">Visible to students</span>
                  <small className="block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Only published scores appear in student marks. Turning this off removes this assessment from their totals.
                  </small>
                </div>
              </label>

              <div className="flex items-center justify-end gap-3 pt-2">
                {dirty && (
                  <button
                    type="button"
                    onClick={() => setDrafts(current => ({ ...current, [saved.id]: saved }))}
                    className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5"
                  >
                    Discard changes
                  </button>
                )}
                <button
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs disabled:opacity-50"
                  disabled={saving || !dirty}
                >
                  Save scores
                </button>
                <Magnet padding={8} magnetStrength={2}>
                  <button
                    className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs disabled:opacity-50"
                    disabled={saving || !dirty}
                  >
                    Save scores
                  </button>
                </Magnet>
              </div>
            </form>
          </Panel>
        </div>

        <div className="lg:col-span-4 space-y-6">
          <Panel title="Assessment summary" subtitle="Based on scores in this editor">
            <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 border border-slate-100 text-center mb-4">
            <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-100 dark:border-white/5 text-center mb-4">
              <div>
                <strong className="block text-xl font-bold text-slate-900">{graded.length}</strong>
                <small className="text-[10px] text-slate-500">Scores entered</small>
                <strong className="block text-xl font-bold text-slate-900 dark:text-white">{graded.length}</strong>
                <small className="text-[10px] text-slate-500 dark:text-slate-400">Scores entered</small>
              </div>
              <div>
                <strong className="block text-xl font-bold text-amber-600">
                <strong className="block text-xl font-bold text-amber-600 dark:text-amber-400">
                  {resources.data.students.length - graded.length}
                </strong>
                <small className="text-[10px] text-slate-500">Not graded</small>
                <small className="text-[10px] text-slate-500 dark:text-slate-400">Not graded</small>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-indigo-50/80 text-center border border-indigo-100">
              <strong className="text-2xl font-bold text-indigo-700 block font-mono">
            <div className="p-4 rounded-xl bg-indigo-50/80 dark:bg-indigo-950/40 text-center border border-indigo-100 dark:border-indigo-900/60">
              <strong className="text-2xl font-bold text-indigo-700 dark:text-indigo-300 block font-mono">
                {pct(graded.length ? (sum(graded) / graded.length / 50) * 100 : null)}
              </strong>
              <p className="text-xs text-indigo-900 mt-0.5">Class assessment average</p>
              <p className="text-xs text-indigo-900 dark:text-indigo-200 mt-0.5">Class assessment average</p>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}

export function ClassOverview({
  resources,
  exportReport
}: {
  resources: AcademicResources;
  exportReport: () => void;
}) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('All students');
  const [sort, setSort] = useState('Roll number');

  const students = resources.data.students;
  const earned = sum(students.map(student => student.totalEarned));
  const possible = sum(students.map(student => student.totalPossible));
  const attended = sum(students.map(student => student.attended));
  const held = sum(students.map(student => student.held));
  const atRisk = students.filter(student => student.subjects.some(row => row.attendancePercent < 75));

  let rows = students.filter(
    student =>
      (student.name + ' ' + student.id).toLowerCase().includes(query.toLowerCase()) &&
      (filter !== 'Needs support' || student.subjects.some(row => row.attendancePercent < 75))
  );

  if (sort === 'Average') rows = [...rows].sort((a, b) => (b.semesterAverage ?? -1) - (a.semesterAverage ?? -1));

  return (
    <div className="space-y-6">
      <Heading
        eyebrow="CLASS OVERVIEW"
        title="A clearer picture of your class."
        subtitle="Calculated academic progress and attendance for the enrolled demo roster."
        action={
          <button
            onClick={exportReport}
            className="px-4 py-2 rounded-xl bg-white border border-slate-200/80 hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-2xs transition-all flex items-center gap-1.5"
          >
            <Download size={13} />
            <span>Export report</span>
          </button>
          <Magnet padding={10} magnetStrength={2}>
            <button
              onClick={exportReport}
              className="px-4 py-2 rounded-xl bg-white dark:bg-[#101625] border border-slate-200/80 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5 text-xs font-semibold text-slate-700 dark:text-slate-300 shadow-2xs transition-all flex items-center gap-1.5"
            >
              <Download size={13} />
              <span>Export report</span>
            </button>
          </Magnet>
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
            icon: 'CalendarCheck1',
            tone: 'muted'
          },
          {
            label: 'Scoring above 75%',
            value: students.filter(student => (student.semesterAverage ?? 0) >= 75).length + ' / ' + students.length,
            note: 'Current published average',
            icon: 'CircleCheck',
            tone: 'muted'
          },
          {
            label: 'Attendance alerts',
            value: String(atRisk.length).padStart(2, '0'),
            note: 'Below 75% in at least 1 subject',
            icon: 'Clock3',
            tone: 'amber-text'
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
              {subjects.map(subject => {
                const records = students.flatMap(student => student.subjects.filter(row => row.subject === subject));
                const outOf = sum(records.map(row => row.maximum));
                const average = outOf ? (sum(records.map(row => row.total)) / outOf) * 100 : null;
                return (
                  <div key={subject} className="flex items-center gap-3">
                    <span className="w-32 text-xs font-medium text-slate-700 truncate shrink-0">{subject}</span>
                    <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                    <span className="w-32 text-xs font-medium text-slate-700 dark:text-slate-300 truncate shrink-0">{subject}</span>
                    <div className="flex-1 h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-indigo-600 rounded-full transition-all duration-300"
                        className="h-full bg-indigo-600 dark:bg-indigo-500 rounded-full transition-all duration-300"
                        style={{ width: `${average ?? 0}%` }}
                      />
                    </div>
                    <strong className="text-xs font-bold text-slate-800 font-mono w-12 text-right">
                    <strong className="text-xs font-bold text-slate-800 dark:text-slate-200 font-mono w-12 text-right">
                      {pct(average)}
                    </strong>
                  </div>
                );
              })}
            </div>
          </Panel>
        </div>
      </div>

      <Panel
        title="Student roster"
        subtitle={students.length + ' enrolled demo students · Computer Science · Section A'}
        action={
          <button
            className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-1"
            className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
            onClick={() => setFilter('Needs support')}
          >
            <span>View attendance alerts</span>
            <ArrowRight size={13} />
          </button>
        }
      >
        <div className="flex items-center justify-between gap-4 mb-4 flex-wrap">
          <div className="relative w-full sm:w-64">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              aria-label="Search class roster"
              placeholder="Search name or roll no..."
              value={query}
              onChange={event => setQuery(event.target.value)}
              className="w-full pl-8 py-1.5 text-xs rounded-xl"
            />
          </div>

          <div className="flex items-center gap-3">
            <Select value={filter} onChange={setFilter} options={['All students', 'Needs support']} label="Student status" />
            <Select value={sort} onChange={setSort} options={['Roll number', 'Average']} label="Sort students" />
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {['STUDENT', 'ROLL NO.', 'AVERAGE', 'ATTENDANCE', 'STATUS'].map(x => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(student => {
                const risk = student.subjects.some(row => row.attendancePercent < 75);
                return (
                  <tr key={student.id}>
                    <td>{person(student)}</td>
                    <td className="text-xs font-mono text-slate-600">{student.id}</td>
                    <td className="text-xs font-mono font-bold text-slate-900">{pct(student.semesterAverage)}</td>
                    <td className="text-xs font-mono text-slate-600 dark:text-slate-400">{student.id}</td>
                    <td className="text-xs font-mono font-bold text-slate-900 dark:text-white">{pct(student.semesterAverage)}</td>
                    <td
                      className={`text-xs font-mono font-bold ${
                        student.attendancePercent < 75 ? 'text-rose-600' : 'text-slate-900'
                        student.attendancePercent < 75 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {pct(student.attendancePercent)}
                    </td>
                    <td>
                      <Badge tone={risk ? 'amber' : 'green'}>{risk ? 'Attendance alert' : 'On track'}</Badge>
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
