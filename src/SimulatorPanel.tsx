import { useMemo, useState } from 'react';
import { assessmentKinds, gradeFor, pointsFor, type AcademicStudent } from './academic-data';
import { Badge, Panel, Select } from './ui';
import { Calculator, ShieldCheck, AlertTriangle, TrendingUp } from 'lucide-react';

export function SgpaSimulatorPanel({ student }: { student: AcademicStudent }) {
  const [targetSgpa, setTargetSgpa] = useState(8.5);
  // Per-subject simulated "what-if" score (out of 50) for remaining/hypothetical assessment
  const [simScores, setSimScores] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    for (const s of student.subjects) {
      const available = s.scores.filter((n): n is number => n !== null);
      const avg = available.length ? Math.round(available.reduce((a, b) => a + b, 0) / available.length) : 38;
      initial[s.subject] = avg;
    }
    return initial;
  });

  const projection = useMemo(() => {
    const rows = student.subjects.map(row => {
      const missingCount = row.scores.filter(s => s === null).length;
      const hypo = simScores[row.subject] ?? 38;
      // If all 3 are already published, simulate replacing the final "Course" slot to let students explore outcomes
      const effectiveScores =
        missingCount > 0
          ? row.scores.map(s => (s === null ? hypo : s))
          : [row.scores[0] ?? hypo, row.scores[1] ?? hypo, hypo];
      const earned = effectiveScores.reduce((sum, n) => sum + n, 0);
      const percent = (earned / 150) * 100;
      return {
        subject: row.subject,
        code: row.code,
        isHypotheticalFinal: missingCount === 0,
        hypoScore: hypo,
        projectedPercent: percent,
        projectedGrade: gradeFor(percent),
        points: pointsFor(percent)
      };
    });
    const projectedSgpa = rows.length ? rows.reduce((s, r) => s + r.points, 0) / rows.length : 0;
    return { rows, projectedSgpa };
  }, [student.subjects, simScores]);

  const gap = projection.projectedSgpa - targetSgpa;

  return (
    <Panel
      title="Target SGPA & Score What-If Simulator"
      subtitle="Slide expected marks (out of 50) to forecast grades and exam-day targets."
      action={
        <Badge tone={gap >= 0 ? 'green' : 'amber'}>
          Projected SGPA: {projection.projectedSgpa.toFixed(2)}
        </Badge>
      }
    >
      <div className="space-y-4">
        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-100 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Calculator size={16} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
            <div>
              <strong className="block text-xs font-semibold text-slate-900 dark:text-white">
                Target Semester GPA: {targetSgpa.toFixed(1)}
              </strong>
              <small className="text-[11px] text-slate-500 dark:text-slate-400">
                {gap >= 0
                  ? `You exceed your target by +${gap.toFixed(2)} points at these marks.`
                  : `${Math.abs(gap).toFixed(2)} points short — raise marks in lower-scoring subjects below.`}
              </small>
            </div>
          </div>
          <input
            type="range"
            min={6}
            max={10}
            step={0.1}
            value={targetSgpa}
            aria-label="Target SGPA"
            onChange={e => setTargetSgpa(Number(e.target.value))}
            className="w-full sm:w-44 accent-indigo-600"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {projection.rows.map(row => (
            <div
              key={row.subject}
              className="p-3 rounded-xl border border-slate-100 dark:border-white/10 bg-white dark:bg-[#101625] space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <strong className="text-xs font-semibold text-slate-900 dark:text-white block">{row.subject}</strong>
                  <small className="text-[10px] text-slate-400">
                    {row.isHypotheticalFinal ? `If ${assessmentKinds[2]} = ` : 'If missing slots = '}
                    <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">{row.hypoScore}/50</span>
                  </small>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-mono text-slate-500">{row.projectedPercent.toFixed(1)}%</span>
                  <Badge tone={row.projectedPercent >= 80 ? 'green' : row.projectedPercent >= 60 ? 'blue' : 'amber'}>
                    {row.projectedGrade}
                  </Badge>
                </div>
              </div>
              <input
                type="range"
                min={0}
                max={50}
                step={1}
                value={row.hypoScore}
                aria-label={`Simulated score for ${row.subject}`}
                onChange={e => setSimScores(prev => ({ ...prev, [row.subject]: Number(e.target.value) }))}
                className="w-full accent-indigo-600"
              />
            </div>
          ))}
        </div>
      </div>
    </Panel>
  );
}

export function AttendanceSimulatorPanel({ student }: { student: AcademicStudent }) {
  const [selectedSubj, setSelectedSubj] = useState(student.subjects[0]?.subject ?? '');
  const [delta, setDelta] = useState(0); // negative = miss classes, positive = attend consecutive classes

  const row = student.subjects.find(s => s.subject === selectedSubj) ?? student.subjects[0];
  if (!row) return null;

  const extraAttended = delta > 0 ? delta : 0;
  const extraHeld = Math.abs(delta);
  const nextAttended = row.attended + extraAttended;
  const nextHeld = row.held + extraHeld;
  const nextPct = nextHeld ? (nextAttended / nextHeld) * 100 : 0;
  const safe = nextPct >= 75;
  const neededAfter = safe ? 0 : Math.max(0, Math.ceil((0.75 * nextHeld - nextAttended) / 0.25));

  return (
    <Panel
      title="75% Attendance Bunk & Recovery Simulator"
      subtitle="Forecast exam eligibility before skipping or planning make-up sessions."
      action={
        <Badge tone={safe ? 'green' : 'red'}>
          Projected: {nextPct.toFixed(1)}%
        </Badge>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <Select
            label="Subject to simulate"
            value={row.subject}
            onChange={v => {
              setSelectedSubj(v);
              setDelta(0);
            }}
            options={student.subjects.map(s => s.subject)}
          />
          <div className="flex items-center gap-2 flex-wrap">
            {[-4, -2, -1, 0, 2, 4, 6].map(n => (
              <button
                type="button"
                key={n}
                onClick={() => setDelta(n)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-mono font-semibold border transition-colors ${
                  delta === n
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-white dark:bg-[#101625] border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-indigo-400'
                }`}
              >
                {n === 0 ? 'Current' : n > 0 ? `+${n} attend` : `${n} miss`}
              </button>
            ))}
          </div>
        </div>

        <div
          className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
            safe
              ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/50'
              : 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900/50'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {safe ? (
              <ShieldCheck size={17} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle size={17} className="text-rose-600 dark:text-rose-400 shrink-0" />
            )}
            <div>
              <strong className="block text-xs font-semibold text-slate-900 dark:text-white">
                {nextAttended} / {nextHeld} classes ({nextPct.toFixed(1)}%)
              </strong>
              <small className="text-[11px] text-slate-600 dark:text-slate-300">
                {safe
                  ? `Eligible for exams (${Math.max(0, Math.floor(nextAttended / 0.75 - nextHeld))} safe skips remaining).`
                  : `Below 75% threshold — you would need ${neededAfter} consecutive attended classes afterward to recover.`}
              </small>
            </div>
          </div>
          <TrendingUp size={15} className="text-slate-400 hidden sm:block shrink-0" />
        </div>
      </div>
    </Panel>
  );
}
