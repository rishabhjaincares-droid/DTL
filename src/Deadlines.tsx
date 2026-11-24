import { useEffect, useRef, useState } from 'react';
import { type Deadline, dateLabel, initialDeadlines, subjects } from './data';
import { Badge, Heading, Icon, Panel, Select, Magnet, useTheme } from './ui';
import {
  CalendarDays,
  Sparkles,
  Plus,
  ShieldCheck,
  CheckCircle2,
  Clock,
  MoreHorizontal,
  ChevronRight,
  X,
  Trash2
} from 'lucide-react';

type Props = { deadlines: Deadline[]; setDeadlines: (d: Deadline[]) => void; notify: (s: string) => void };

export function Deadlines({ deadlines, setDeadlines, notify }: Props) {
  const { isDark } = useTheme();
  const [view, setView] = useState('Board view');
  const [subject, setSubject] = useState('All subjects');
  const [origin, setOrigin] = useState('All origins');
  const [editing, setEditing] = useState<Deadline | null | undefined>(undefined);
  const [plan, setPlan] = useState(false);

  const visible = deadlines.filter(
    d => (subject === 'All subjects' || d.subject === subject) && (origin === 'All origins' || d.origin === origin)
  );

  function updateStatus(id: string, status: Deadline['status']) {
    setDeadlines(deadlines.map(d => (d.id === id ? { ...d, status } : d)));
  }

  const open = deadlines.filter(d => d.status !== 'Completed');
  const sorted = [...open].sort((a, b) => a.date.localeCompare(b.date));

  return (
    <div className="space-y-6">
      <Heading
        eyebrow="YOUR DEADLINES"
        title="A little structure. A lot less stress."
        subtitle="Keep class assignments and your own goals moving forward."
        action={
          <div className="flex items-center gap-3">
            <button
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs transition-all flex items-center gap-1.5"
              onClick={() => setEditing(null)}
            >
              <Plus size={14} />
              <span>Add Personal Deadline</span>
            </button>
            <button
              className="px-4 py-2 rounded-xl bg-white border border-slate-200/80 hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-2xs transition-all flex items-center gap-1.5"
              onClick={() => {
                setPlan(true);
                setTimeout(() => document.getElementById('planner')?.scrollIntoView({ behavior: 'smooth' }), 0);
              }}
            >
              <Sparkles size={14} className="text-indigo-600" />
              <span>AI Planner</span>
            </button>
            <Magnet padding={10} magnetStrength={2}>
              <button
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs transition-all flex items-center gap-1.5"
                onClick={() => setEditing(null)}
              >
                <Plus size={14} />
                <span>Add Personal Deadline</span>
              </button>
            </Magnet>
            <Magnet padding={10} magnetStrength={2}>
              <button
                className="px-4 py-2 rounded-xl bg-white dark:bg-[#101625] border border-slate-200/80 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5 text-xs font-semibold text-slate-700 dark:text-slate-300 shadow-2xs transition-all flex items-center gap-1.5"
                onClick={() => {
                  setPlan(true);
                  setTimeout(() => document.getElementById('planner')?.scrollIntoView({ behavior: 'smooth' }), 0);
                }}
              >
                <Sparkles size={14} className="text-indigo-600 dark:text-indigo-400" />
                <span>AI Planner</span>
              </button>
            </Magnet>
          </div>
        }
      />

      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 p-2 bg-slate-100/60 rounded-2xl border border-slate-200/60">
        <div className="inline-flex items-center bg-white p-1 rounded-xl border border-slate-200/70 shadow-2xs">
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 p-2 bg-slate-100/60 dark:bg-white/5 rounded-2xl border border-slate-200/60 dark:border-white/10">
        <div className="inline-flex items-center bg-white dark:bg-[#101625] p-1 rounded-xl border border-slate-200/70 dark:border-white/10 shadow-2xs">
          {['Board view', 'List view'].map(v => (
            <button
              key={v}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                view === v ? 'bg-indigo-600 text-white font-semibold shadow-xs' : 'text-slate-600 hover:text-slate-900'
                view === v
                  ? 'bg-indigo-600 text-white font-semibold shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
              onClick={() => setView(v)}
            >
              {v}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <Select value={subject} onChange={setSubject} options={['All subjects', ...subjects]} label="Filter deadlines by subject" />
          <Select value={origin} onChange={setOrigin} options={['All origins', 'Teacher assigned', 'Personal']} label="Filter deadlines by origin" />
          <span className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200/70 text-xs font-medium text-slate-600 shadow-2xs">
            <CalendarDays size={13} className="text-indigo-600" />
          <span className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-[#101625] border border-slate-200/70 dark:border-white/10 text-xs font-medium text-slate-600 dark:text-slate-300 shadow-2xs">
            <CalendarDays size={13} className="text-indigo-600 dark:text-indigo-400" />
            <span>16 Feb – 8 Mar</span>
          </span>
        </div>
      </div>

      {/* Summary line */}
      <div className="flex items-center justify-between text-xs text-slate-500 flex-wrap gap-3 px-1">
      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 flex-wrap gap-3 px-1">
        <div className="flex items-center gap-4">
          <strong className="text-slate-900 font-bold">{open.length} open deadlines</strong>
          <span className="text-amber-600 font-medium">{open.filter(d => d.date <= '2026-02-18').length} due soon</span>
          <strong className="text-slate-900 dark:text-white font-bold">{open.length} open deadlines</strong>
          <span className="text-amber-600 dark:text-amber-400 font-medium">{open.filter(d => d.date <= '2026-02-18').length} due soon</span>
          <span>{deadlines.filter(d => d.status === 'Completed').length} recently completed</span>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone="purple">Teacher assigned</Badge>
          <Badge tone="blue">Personal</Badge>
        </div>
      </div>

      {/* Board or List view */}
      {view === 'Board view' ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-start">
          {(['To do', 'In progress', 'Completed'] as const).map(status => (
            <section
              className="bg-slate-100/70 rounded-2xl p-4 min-h-[220px] border border-slate-200/60 space-y-3"
              className="bg-slate-100/70 dark:bg-[#0c111d] rounded-2xl p-4 min-h-[220px] border border-slate-200/60 dark:border-white/10 space-y-3"
              key={status}
              onDragOver={e => e.preventDefault()}
              onDrop={e => {
                e.preventDefault();
                updateStatus(e.dataTransfer.getData('text/plain'), status);
              }}
            >
              <div className="flex items-center justify-between text-xs font-bold text-slate-700 pb-1">
              <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200 pb-1">
                <span className="tracking-tight">{status}</span>
                <span className="px-2 py-0.5 rounded-full bg-white text-slate-600 text-[11px] font-semibold shadow-2xs border border-slate-200/50">
                <span className="px-2 py-0.5 rounded-full bg-white dark:bg-[#161e33] text-slate-600 dark:text-slate-300 text-[11px] font-semibold shadow-2xs border border-slate-200/50 dark:border-white/10">
                  {visible.filter(d => d.status === status).length}
                </span>
              </div>

              <div className="space-y-3">
                {visible
                  .filter(d => d.status === status)
                  .map(d => (
                    <article
                      className={`bg-white rounded-xl border border-slate-200/80 p-4 shadow-2xs transition-all duration-200 hover:shadow-md hover:border-slate-300 cursor-grab active:cursor-grabbing ${
                      className={`bg-white dark:bg-[#101625] rounded-xl border border-slate-200/80 dark:border-white/10 p-4 shadow-2xs transition-all duration-200 hover:shadow-md hover:border-slate-300 dark:hover:border-indigo-500/40 cursor-grab active:cursor-grabbing ${
                        d.status === 'Completed' ? 'opacity-70' : ''
                      }`}
                      key={d.id}
                      draggable
                      onDragStart={e => e.dataTransfer.setData('text/plain', d.id)}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <Badge tone={d.origin === 'Personal' ? 'blue' : 'purple'}>{d.origin}</Badge>
                        <details className="relative">
                          <summary
                            aria-label={'Actions for deadline: ' + d.title}
                            className="list-none p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-50 cursor-pointer"
                            className="list-none p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer"
                          >
                            <MoreHorizontal size={15} />
                          </summary>
                          <div className="absolute right-0 top-full mt-1 w-44 bg-white border border-slate-200 rounded-xl shadow-lg p-2 z-30 space-y-1">
                          <div className="absolute right-0 top-full mt-1 w-44 bg-white dark:bg-[#0c111d] border border-slate-200 dark:border-white/10 rounded-xl shadow-lg p-2 z-30 space-y-1">
                            <Select
                              value={d.status}
                              onChange={s => updateStatus(d.id, s as Deadline['status'])}
                              options={['To do', 'In progress', 'Completed']}
                              label={'Status for ' + d.title}
                              className="w-full text-xs"
                            />
                            {d.origin === 'Personal' && (
                              <button
                                aria-label={'Edit ' + d.title}
                                onClick={() => setEditing(d)}
                                className="w-full text-left px-2.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50 rounded-lg"
                                className="w-full text-left px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5 rounded-lg"
                              >
                                Edit deadline
                              </button>
                            )}
                          </div>
                        </details>
                      </div>

                      <label className="flex items-start gap-2.5 cursor-pointer mt-1">
                        <input
                          type="checkbox"
                          checked={d.status === 'Completed'}
                          onChange={() => updateStatus(d.id, d.status === 'Completed' ? 'To do' : 'Completed')}
                          className="mt-0.5"
                        />
                        <strong
                          className={`text-xs font-semibold text-slate-900 leading-snug ${
                            d.status === 'Completed' ? 'line-through text-slate-400' : ''
                          className={`text-xs font-semibold text-slate-900 dark:text-white leading-snug ${
                            d.status === 'Completed' ? 'line-through text-slate-400 dark:text-slate-500' : ''
                          }`}
                        >
                          {d.title}
                        </strong>
                      </label>

                      {d.notes && <p className="text-[11px] text-slate-500 mt-2 pl-6 leading-relaxed">{d.notes}</p>}
                      {d.notes && <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2 pl-6 leading-relaxed">{d.notes}</p>}

                      <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap text-[11px]">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 font-medium text-[10px]">
                      <div className="mt-3 pt-3 border-t border-slate-100 dark:border-white/5 flex items-center justify-between gap-2 flex-wrap text-[11px]">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium text-[10px]">
                          {d.subject}
                        </span>
                        <div
                          className={`flex items-center gap-1 font-medium ${
                            d.status === 'Completed'
                              ? 'text-emerald-600'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : d.date <= '2026-02-18'
                              ? 'text-amber-600 font-semibold'
                              : 'text-slate-400'
                              ? 'text-amber-600 dark:text-amber-400 font-semibold'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          <Clock size={12} />
                          <span>
                            {d.status === 'Completed'
                              ? d.origin === 'Personal'
                                ? 'Completed'
                                : 'Submitted'
                              : d.date === '2026-02-17'
                              ? 'Tomorrow'
                              : dateLabel(d.date)}
                          </span>
                        </div>
                      </div>

                      {d.origin === 'Teacher assigned' && (
                        <small className="block text-[10px] text-slate-400 mt-2 pt-2 border-t border-slate-50">
                        <small className="block text-[10px] text-slate-400 dark:text-slate-500 mt-2 pt-2 border-t border-slate-50 dark:border-white/5">
                          Assigned by{' '}
                          {d.assignedBy ??
                            ({
                              'Mathematics IV': 'Prof. Daniel Lee',
                              'Operating Systems': 'Prof. Sarah Patel',
                              'Computer Networks': 'Prof. James Wilson'
                            } as Record<string, string>)[d.subject] ??
                            'Dr. Maya Chen'}{' '}
                          · {d.className ?? 'CS 2A'}
                        </small>
                      )}
                    </article>
                  ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <Panel>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>DEADLINE</th>
                  <th>SUBJECT</th>
                  <th>ORIGIN</th>
                  <th>DUE</th>
                  <th>STATUS</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {visible.map(d => (
                  <tr key={d.id}>
                    <td>
                      <strong className="block text-xs font-semibold text-slate-900">{d.title}</strong>
                      <small className="text-slate-500">{d.notes}</small>
                      <strong className="block text-xs font-semibold text-slate-900 dark:text-white">{d.title}</strong>
                      <small className="text-slate-500 dark:text-slate-400">{d.notes}</small>
                    </td>
                    <td>{d.subject}</td>
                    <td>
                      <Badge tone={d.origin === 'Personal' ? 'blue' : 'purple'}>{d.origin}</Badge>
                    </td>
                    <td className="text-xs text-slate-600 font-mono">
                    <td className="text-xs text-slate-600 dark:text-slate-400 font-mono">
                      {dateLabel(d.date)} · {deadlineTime(d.time)}
                    </td>
                    <td>
                      <Select
                        value={d.status}
                        onChange={s => updateStatus(d.id, s as Deadline['status'])}
                        options={['To do', 'In progress', 'Completed']}
                        label={'Status for ' + d.title}
                      />
                    </td>
                    <td>
                      {d.origin === 'Personal' && (
                        <button
                          onClick={() => setEditing(d)}
                          className="px-2.5 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50 rounded-lg"
                          className="px-2.5 py-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 rounded-lg"
                        >
                          Edit
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {!visible.length && (
        <div className="text-center py-12 rounded-2xl bg-white border border-slate-200 text-slate-400 text-xs">
        <div className="text-center py-12 rounded-2xl bg-white dark:bg-[#101625] border border-slate-200 dark:border-white/10 text-slate-400 text-xs">
          No deadlines match these filters.
        </div>
      )}

      <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-100 flex items-start gap-3 text-xs text-indigo-900">
        <ShieldCheck size={18} className="text-indigo-600 shrink-0 mt-0.5" />
      <div className="p-4 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/60 flex items-start gap-3 text-xs text-indigo-900 dark:text-indigo-200">
        <ShieldCheck size={18} className="text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
        <div>
          <strong className="font-semibold block text-indigo-950">Your goals, your pace</strong>
          <p className="text-indigo-800/80 mt-0.5">
          <strong className="font-semibold block text-indigo-950 dark:text-indigo-100">Your goals, your pace</strong>
          <p className="text-indigo-800/80 dark:text-indigo-300/80 mt-0.5">
            Personal deadlines are only visible to you. Teacher-assigned deadlines are shared with your class and can’t be edited.
          </p>
        </div>
      </div>

      <DeadlineCalendar
        events={visible.map(d => ({
          id: d.id,
          date: d.date,
          title: d.title,
          label:
            ({
              '1': 'Report due',
              '2': 'Problem set',
              '3': 'Mock test',
              '4': 'Personal study',
              '5': 'Lab due',
              '6': 'Networks due'
            } as Record<string, string>)[d.id] ?? d.title,
          onClick: () => (d.origin === 'Personal' ? setEditing(d) : notify(d.title + ' · ' + d.status))
        }))}
      />

      {/* AI Planner Section */}
      <div id="planner" className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">AI Suggested Planner</h2>
            <p className="text-xs text-slate-500 mt-0.5">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">AI Suggested Planner</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              A suggested schedule that balances urgency, effort and your available study time.
            </p>
          </div>
          <Badge tone="purple">{Math.min(4, sorted.length)} steps</Badge>
        </div>

        <Panel className="space-y-4">
          <div className="flex items-center gap-3 p-3.5 rounded-xl bg-indigo-50/60 border border-indigo-100">
          <div className="flex items-center gap-3 p-3.5 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/60">
            <span className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
              <Sparkles size={16} />
            </span>
            <div>
              <h3 className="text-xs font-bold text-slate-900">{plan ? 'Your suggested plan' : 'AI Planner'}</h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
              <h3 className="text-xs font-bold text-slate-900 dark:text-white">{plan ? 'Your suggested plan' : 'AI Planner'}</h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {open.length} open deadlines this week. Start with the nearest due date, then split larger tasks into focused
                sessions.
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            {sorted.slice(0, 4).map((d, i) => {
              const original = initialDeadlines.find(item => item.id === d.id);
              const reference = original?.title === d.title && original?.date === d.date ? studentPlan[d.id] : undefined;
              return (
                <div
                  className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50/70 border border-slate-100"
                  className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50/70 dark:bg-white/5 border border-slate-100 dark:border-white/5"
                  key={d.id}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-6 h-6 rounded-full bg-white border border-slate-200 text-slate-700 font-bold text-[11px] flex items-center justify-center shrink-0">
                    <span className="w-6 h-6 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 font-bold text-[11px] flex items-center justify-center shrink-0">
                      {i + 1}
                    </span>
                    <div className="min-w-0">
                      <strong className="block text-xs font-semibold text-slate-900 truncate">
                      <strong className="block text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {reference?.[0] ?? dateLabel(d.date) + ' — ' + d.title}
                      </strong>
                      <small className="block text-[11px] text-slate-500 truncate">
                      <small className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {reference?.[1] ?? 'Due ' + dateLabel(d.date) + ' · Plan a 45–60 minute study block.'}
                      </small>
                    </div>
                  </div>
                  <Badge tone={d.origin === 'Personal' ? 'blue' : 'purple'}>
                    {reference?.[2] ?? (d.origin === 'Personal' ? 'Personal' : 'Teacher')}
                  </Badge>
                </div>
              );
            })}
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70 flex items-start gap-3 text-xs text-slate-600">
            <Clock size={16} className="text-indigo-600 shrink-0 mt-0.5" />
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200/70 dark:border-white/10 flex items-start gap-3 text-xs text-slate-600 dark:text-slate-300">
            <Clock size={16} className="text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
            <div>
              <strong className="font-semibold text-slate-900 block">Recommended rhythm</strong>
              <strong className="font-semibold text-slate-900 dark:text-white block">Recommended rhythm</strong>
              <p className="mt-0.5">
                Start with 45–60 minute blocks and 10-minute breaks. Adjust times around classes; keep a buffer before each due date.
              </p>
            </div>
          </div>
        </Panel>
      </div>

      {editing !== undefined && (
        <DeadlineModal
          deadline={editing}
          close={() => setEditing(undefined)}
          save={d => {
            setDeadlines(editing ? deadlines.map(x => (x.id === d.id ? d : x)) : [...deadlines, d]);
            setEditing(undefined);
            notify(editing ? 'Deadline update queued.' : 'Personal deadline creation queued.');
          }}
          remove={
            editing
              ? () => {
                  setDeadlines(deadlines.filter(d => d.id !== editing.id));
                  setEditing(undefined);
                  notify('Personal deadline removal queued.');
                }
              : undefined
          }
        />
      )}
    </div>
  );
}

function DeadlineModal({
  deadline,
  close,
  save,
  remove
}: {
  deadline: Deadline | null;
  close: () => void;
  save: (d: Deadline) => void;
  remove?: () => void;
}) {
  const [form, setForm] = useState<Deadline>(
    deadline ?? {
      id: crypto.randomUUID(),
      title: '',
      subject: subjects[0],
      date: '2026-02-18',
      time: '19:00',
      priority: 'Medium',
      notes: '',
      origin: 'Personal',
      status: 'To do'
    }
  );
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="deadline-modal p-0 rounded-2xl bg-white border border-slate-200/80 shadow-2xl max-w-lg w-full"
      className="deadline-modal p-0 rounded-2xl bg-white dark:bg-[#0c111d] border border-slate-200/80 dark:border-white/10 shadow-2xl max-w-lg w-full text-slate-900 dark:text-slate-100"
      onCancel={close}
      onClick={e => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="flex items-center justify-between p-5 border-b border-slate-100">
      <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-white/10">
        <div>
          <h2 className="text-base font-bold text-slate-900">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            {deadline ? 'Edit Personal Deadline' : 'Add Personal Deadline'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">Make time for what you want to achieve.</p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Make time for what you want to achieve.</p>
        </div>
        <button
          type="button"
          aria-label="Close dialog"
          className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-50"
          className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5"
          onClick={close}
        >
          <X size={16} />
        </button>
      </div>

      <form
        onSubmit={e => {
          e.preventDefault();
          if (form.title.trim()) save({ ...form, title: form.title.trim() });
        }}
        className="p-5 space-y-4"
      >
        <Badge tone="blue">Personal · Only visible to you</Badge>

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-slate-700">Deadline title *</label>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Deadline title *</label>
          <input
            autoFocus
            required
            maxLength={120}
            placeholder="e.g. Review AVL tree rotations"
            value={form.title}
            onChange={e => setForm({ ...form, title: e.target.value })}
            className="w-full text-xs"
          />
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-slate-700">Subject *</label>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Subject *</label>
          <Select
            label="Deadline subject"
            value={form.subject}
            onChange={subject => setForm({ ...form, subject })}
            options={subjects}
            className="w-full text-xs"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">Due date *</label>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Due date *</label>
            <input
              required
              type="date"
              value={form.date}
              onChange={e => setForm({ ...form, date: e.target.value })}
              className="w-full text-xs"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">Due time</label>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Due time</label>
            <input
              required
              type="time"
              value={form.time}
              onChange={e => setForm({ ...form, time: e.target.value })}
              className="w-full text-xs"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">Priority</label>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Priority</label>
            <Select
              label="Priority"
              value={form.priority}
              onChange={priority => setForm({ ...form, priority })}
              options={['Low', 'Medium', 'High']}
              className="w-full text-xs"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">Status</label>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Status</label>
            <Select
              label="Deadline status"
              value={form.status}
              onChange={status => setForm({ ...form, status: status as Deadline['status'] })}
              options={['To do', 'In progress', 'Completed']}
              className="w-full text-xs"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-slate-700">Notes (optional)</label>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Notes (optional)</label>
          <textarea
            rows={3}
            value={form.notes}
            onChange={e => setForm({ ...form, notes: e.target.value })}
            className="w-full text-xs resize-none"
            placeholder="Add relevant chapters, resources, or links..."
          />
        </div>

        <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-100 text-xs text-indigo-900">
        <div className="p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/60 text-xs text-indigo-900 dark:text-indigo-200">
          <strong className="block font-semibold">A goal that’s just for you</strong>
          <p className="text-[11px] text-indigo-800/80 mt-0.5">
          <p className="text-[11px] text-indigo-800/80 dark:text-indigo-300/80 mt-0.5">
            Stored in your personal workspace by the local backend database.
          </p>
        </div>

        <div className="flex items-center justify-between pt-4 border-t border-slate-100">
        <div className="flex items-center justify-between pt-4 border-t border-slate-100 dark:border-white/10">
          {remove ? (
            <button
              type="button"
              onClick={remove}
              className="px-3 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 rounded-xl transition-colors flex items-center gap-1.5"
              className="px-3 py-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-xl transition-colors flex items-center gap-1.5"
            >
              <Trash2 size={13} />
              <span>Delete deadline</span>
            </button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={close}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs transition-colors"
            >
              {deadline ? 'Save changes' : '+ Create deadline'}
            </button>
          </div>
        </div>
      </form>
    </dialog>
  );
}

const studentPlan: Record<string, string[]> = {
  '1': [
    '16 Feb · 6:00–7:00 PM — Database normalization report',
    'Due 17 Feb · Draft the report tonight; proofread before submission.',
    'Teacher'
  ],
  '4': [
    '17 Feb · 5:00–5:45 PM — Revise trees & graph traversal',
    'Personal · Due 18 Feb · Keep your existing study target on track.',
    'Personal'
  ],
  '2': [
    '18 Feb · 6:00–7:00 PM — Probability problem set',
    'Teacher assigned · Due 19 Feb · Leave a short final-check buffer.',
    'Teacher'
  ],
  '5': [
    '19–22 Feb · Daily focus blocks — Lab, networks & mock',
    'Lab due 20 Feb · Networks due 22 Feb · Personal mock due 23 Feb.',
    'Mixed'
  ]
};

function deadlineTime(value: string) {
  const [h, m] = value.split(':').map(Number);
  return (h % 12 || 12) + ':' + String(m).padStart(2, '0') + ' ' + (h < 12 ? 'AM' : 'PM');
}

export function DeadlineCalendar({
  events
}: {
  events: { id: string; date: string; title: string; label?: string; onClick: () => void }[];
}) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-slate-900">Calendar</h2>
          <p className="text-xs text-slate-500 mt-0.5">16 Feb – 8 Mar · Due dates at a glance</p>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Calendar</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">16 Feb – 8 Mar · Due dates at a glance</p>
        </div>
        <span className="text-xs font-semibold text-slate-400">Feb 2026</span>
        <span className="text-xs font-semibold text-slate-400 dark:text-slate-500">Feb 2026</span>
      </div>

      <Panel>
        <div className="month-calendar">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(day => (
            <span className="weekday" key={day}>
              {day}
            </span>
          ))}
          {Array.from({ length: 21 }, (_, i) => {
            const date = new Date(2026, 1, 16 + i);
            const iso =
              '2026-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
            const entries = events.filter(event => event.date === iso);
            return (
              <div className={entries.length ? 'has-events' : ''} key={i}>
                <small>{date.getDate()}</small>
                {entries.length > 1 ? (
                  <details className="calendar-events">
                    <summary className="text-[10px] text-indigo-600 font-semibold cursor-pointer">
                    <summary className="text-[10px] text-indigo-600 dark:text-indigo-400 font-semibold cursor-pointer">
                      {entries.length} deadlines
                    </summary>
                    <div className="space-y-1 mt-1">
                      {entries.map(event => (
                        <button key={event.id} title={event.title} onClick={event.onClick}>
                          {event.label ?? event.title}
                        </button>
                      ))}
                    </div>
                  </details>
                ) : (
                  entries.map(event => (
                    <button key={event.id} title={event.title} onClick={event.onClick}>
                      {event.label ?? event.title}
                    </button>
                  ))
                )}
              </div>
            );
          })}
        </div>
      </Panel>
    </div>
  );
}
