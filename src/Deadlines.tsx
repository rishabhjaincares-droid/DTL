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
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 p-2 bg-slate-100/60 dark:bg-white/5 rounded-2xl border border-slate-200/60 dark:border-white/10">
        <div className="inline-flex items-center bg-white dark:bg-[#101625] p-1 rounded-xl border border-slate-200/70 dark:border-white/10 shadow-2xs">
          {['Board view', 'List view'].map(v => (
            <button
              key={v}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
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
          <span className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-[#101625] border border-slate-200/70 dark:border-white/10 text-xs font-medium text-slate-600 dark:text-slate-300 shadow-2xs">
            <CalendarDays size={13} className="text-indigo-600 dark:text-indigo-400" />
            <span>16 Feb – 8 Mar</span>
          </span>
        </div>
      </div>

      {/* Summary line */}
      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 flex-wrap gap-3 px-1">
        <div className="flex items-center gap-4">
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
              className="bg-slate-100/70 dark:bg-[#0c111d] rounded-2xl p-4 min-h-[220px] border border-slate-200/60 dark:border-white/10 space-y-3"
              key={status}
              onDragOver={e => e.preventDefault()}
              onDrop={e => {
                e.preventDefault();
                updateStatus(e.dataTransfer.getData('text/plain'), status);
              }}
            >
              <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300 pb-1">
                <span>{status}</span>
                <span className="px-2 py-0.5 rounded-full bg-white dark:bg-[#101625] text-slate-600 dark:text-slate-300 text-[11px] font-semibold border border-slate-200/50 dark:border-white/10">
                  {visible.filter(d => d.status === status).length}
                </span>
              </div>

              <div className="space-y-3">
                {visible
                  .filter(d => d.status === status)
                  .map(d => (
                    <article
                      className={`bg-white dark:bg-[#101625] rounded-xl border border-slate-200/80 dark:border-white/10 p-4 shadow-2xs hover:shadow-xs transition-all cursor-grab active:cursor-grabbing ${
                        d.status === 'Completed' ? 'opacity-70' : ''
                      }`}
                      key={d.id}
                      draggable
                      onDragStart={e => e.dataTransfer.setData('text/plain', d.id)}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <Badge tone={d.origin === 'Personal' ? 'blue' : 'purple'}>{d.origin}</Badge>
                        <div className="flex items-center gap-1">
                          <Select
                            value={d.status}
                            onChange={s => updateStatus(d.id, s as Deadline['status'])}
                            options={['To do', 'In progress', 'Completed']}
                            label={'Status for ' + d.title}
                            className="text-[11px] py-1 px-2"
                          />
                          {d.origin === 'Personal' && (
                            <button
                              aria-label={'Edit ' + d.title}
                              onClick={() => setEditing(d)}
                              className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-md transition-colors"
                            >
                              <MoreHorizontal size={14} />
                            </button>
                          )}
                        </div>
                      </div>

                      <label className="flex items-start gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={d.status === 'Completed'}
                          onChange={() => updateStatus(d.id, d.status === 'Completed' ? 'To do' : 'Completed')}
                          className="mt-0.5"
                        />
                        <strong
                          className={`text-xs font-semibold text-slate-900 dark:text-white leading-snug ${
                            d.status === 'Completed' ? 'line-through text-slate-400 dark:text-slate-500' : ''
                          }`}
                        >
                          {d.title}
                        </strong>
                      </label>

                      {d.notes && <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2 pl-6 leading-relaxed">{d.notes}</p>}

                      <div className="mt-3 pt-3 border-t border-slate-100 dark:border-white/10 flex items-center justify-between text-[11px]">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300 font-medium text-[10px]">
                          {d.subject}
                        </span>
                        <div
                          className={`flex items-center gap-1 font-medium ${
                            d.status === 'Completed'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : d.date <= '2026-02-18'
                              ? 'text-amber-600 dark:text-amber-400 font-semibold'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          <Clock size={12} />
                          <span>
                            {d.status === 'Completed' ? (d.origin === 'Personal' ? 'Completed' : 'Submitted') : dateLabel(d.date)}
                            {d.status !== 'Completed' ? ' · ' + deadlineTime(d.time) : ''}
                          </span>
                        </div>
                      </div>

                      {d.origin === 'Teacher assigned' && (
                        <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-2 pt-2 border-t border-slate-50 dark:border-white/5">
                          Assigned by{' '}
                          {d.assignedBy ??
                            ({
                              'Mathematics IV': 'Prof. Daniel Lee',
                              'Operating Systems': 'Prof. Sarah Patel',
                              'Computer Networks': 'Prof. James Wilson'
                            } as Record<string, string>)[d.subject] ??
                            'Dr. Maya Chen'}{' '}
                          · {d.className ?? 'CS 2A'}
                        </p>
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
                  <th>ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                {visible.map(d => (
                  <tr key={d.id}>
                    <td>
                      <strong className="block text-xs font-semibold text-slate-900 dark:text-white">{d.title}</strong>
                      {d.notes && <small className="text-slate-500 dark:text-slate-400 block text-[11px]">{d.notes}</small>}
                    </td>
                    <td className="text-xs font-medium text-slate-700 dark:text-slate-300">{d.subject}</td>
                    <td>
                      <Badge tone={d.origin === 'Personal' ? 'blue' : 'purple'}>{d.origin}</Badge>
                    </td>
                    <td className="text-xs text-slate-600 dark:text-slate-300">
                      {dateLabel(d.date)} · {deadlineTime(d.time)}
                    </td>
                    <td>
                      <Badge tone={d.status === 'Completed' ? 'green' : d.status === 'In progress' ? 'amber' : 'neutral'}>
                        {d.status}
                      </Badge>
                    </td>
                    <td>
                      {d.origin === 'Personal' ? (
                        <button
                          className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                          onClick={() => setEditing(d)}
                        >
                          Edit
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400 dark:text-slate-500">Assigned</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {/* AI Planner Section */}
      <div id="planner">
        <Panel
          title="AI Study Planner"
          subtitle="Smart study blocks arranged to fit your upcoming deadlines."
          action={
            <Badge tone="purple">
              <Sparkles size={12} className="inline mr-1" />
              AI Plan Active
            </Badge>
          }
        >
          <div className="space-y-3 mt-2">
            {Object.entries(studentPlan).map(([id, [time, detail, tag]]) => (
              <div
                key={id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-100 dark:border-white/10 bg-slate-50/50 dark:bg-[#0c111d]"
              >
                <div>
                  <strong className="text-xs font-semibold text-slate-900 dark:text-white block">{time}</strong>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{detail}</p>
                </div>
                <div className="shrink-0">
                  <Badge tone={tag === 'Teacher' ? 'purple' : tag === 'Personal' ? 'blue' : 'neutral'}>{tag}</Badge>
                </div>
              </div>
            ))}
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
      className="deadline-modal p-0 rounded-2xl bg-white dark:bg-[#101625] border border-slate-200/80 dark:border-white/10 shadow-2xl max-w-lg w-full text-slate-900 dark:text-white"
      onCancel={close}
      onClick={e => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-white/10">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            {deadline ? 'Edit Personal Deadline' : 'Add Personal Deadline'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Make time for what you want to achieve.</p>
        </div>
        <button
          type="button"
          aria-label="Close dialog"
          className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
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
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Due time *</label>
            <input
              required
              type="time"
              value={form.time}
              onChange={e => setForm({ ...form, time: e.target.value })}
              className="w-full text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Priority</label>
            <Select
              label="Priority"
              value={form.priority}
              onChange={priority => setForm({ ...form, priority: priority as Deadline['priority'] })}
              options={['Low', 'Medium', 'High']}
              className="w-full text-xs"
            />
          </div>
          <div className="space-y-1.5">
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
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Notes (optional)</label>
          <textarea
            rows={3}
            value={form.notes}
            onChange={e => setForm({ ...form, notes: e.target.value })}
            className="w-full text-xs resize-none"
            placeholder="Add specific pages, references or goals..."
          />
        </div>

        <div className="p-3.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/50 text-xs text-indigo-900 dark:text-indigo-200">
          <strong className="block font-bold">A goal that’s just for you</strong>
          <p className="mt-0.5 text-indigo-800/80 dark:text-indigo-300/80">
            Stored in your personal workspace by the local backend.
          </p>
        </div>

        <div className="flex items-center justify-between pt-4 border-t border-slate-100 dark:border-white/10">
          {remove ? (
            <button
              type="button"
              onClick={remove}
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
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
            >
              Cancel
            </button>
            <Magnet padding={8} magnetStrength={2}>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs transition-colors"
              >
                {deadline ? 'Save changes' : '+ Create deadline'}
              </button>
            </Magnet>
          </div>
        </div>
      </form>
    </dialog>
  );
}

const studentPlan: Record<string, string[]> = {
  '1': ['16 Feb · 6:00–7:00 PM — Database normalization report', 'Due 17 Feb · Draft the report tonight; proofread before submission.', 'Teacher'],
  '4': ['17 Feb · 5:00–5:45 PM — Revise trees & graph traversal', 'Personal · Due 18 Feb · Keep your existing study target on track.', 'Personal'],
  '2': ['18 Feb · 6:00–7:00 PM — Probability problem set', 'Teacher assigned · Due 19 Feb · Leave a short final-check buffer.', 'Teacher'],
  '5': ['19–22 Feb · Daily focus blocks — Lab, networks & mock', 'Lab due 20 Feb · Networks due 22 Feb · Personal mock due 23 Feb.', 'Mixed']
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
    <div className="space-y-4">
      <Panel
        title="Calendar"
        subtitle="16 Feb – 8 Mar · Due dates at a glance"
        action={<small className="text-xs text-slate-400 font-mono">Feb – Mar 2026</small>}
      >
        <div className="grid grid-cols-7 gap-1 text-center mb-2">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(day => (
            <span key={day} className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 py-1">
              {day}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: 21 }, (_, i) => {
            const date = new Date(2026, 1, 16 + i);
            const iso = '2026-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
            const entries = events.filter(event => event.date === iso);
            const isToday = iso === '2026-02-16';
            return (
              <div
                key={i}
                className={`min-h-[56px] p-1.5 rounded-xl border transition-colors flex flex-col justify-between ${
                  isToday
                    ? 'border-indigo-500/50 bg-indigo-50/30 dark:bg-indigo-950/20'
                    : entries.length > 0
                    ? 'border-slate-200 dark:border-white/10 bg-slate-50/60 dark:bg-white/5'
                    : 'border-slate-100 dark:border-white/5 bg-transparent'
                }`}
              >
                <span
                  className={`text-[10px] font-mono font-medium block text-right ${
                    isToday ? 'text-indigo-600 dark:text-indigo-400 font-bold' : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {date.getDate()}
                </span>
                <div className="space-y-1">
                  {entries.slice(0, 2).map(event => (
                    <button
                      key={event.id}
                      title={event.title}
                      onClick={event.onClick}
                      className="w-full text-left truncate text-[10px] font-medium px-1.5 py-0.5 rounded bg-indigo-100/80 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 hover:opacity-80 transition-opacity"
                    >
                      {event.label ?? event.title}
                    </button>
                  ))}
                  {entries.length > 2 && (
                    <span className="text-[9px] text-slate-400 block text-center">+{entries.length - 2} more</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </Panel>
    </div>
  );
}
