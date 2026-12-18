import { useEffect, useRef, useState, useMemo } from 'react';
import { type Deadline, dateLabel, subjects, getIsoDate } from './data';
import {
  arrayBufferToBase64,
  fetchSubmissions,
  submitAssignmentWork,
  type AssignmentSubmission
} from './backend';
import { Badge, Heading, Panel, Select, Magnet } from './ui';
import { PlannerPanel } from './PlannerPanel';
import {
  CalendarDays,
  Sparkles,
  Plus,
  Clock,
  MoreHorizontal,
  X,
  Trash2,
  Upload,
  CheckCircle2
} from 'lucide-react';

type Props = {
  deadlines: Deadline[];
  setDeadlines: (d: Deadline[]) => void;
  notify: (s: string) => void;
  availableSubjects?: string[];
};

export function Deadlines({ deadlines, setDeadlines, notify, availableSubjects }: Props) {
  const [view, setView] = useState('Board view');
  const [subject, setSubject] = useState('All subjects');
  const [origin, setOrigin] = useState('All origins');
  const [editing, setEditing] = useState<Deadline | null | undefined>(undefined);
  const [submittingFor, setSubmittingFor] = useState<Deadline | null>(null);
  const [submissions, setSubmissions] = useState<AssignmentSubmission[]>([]);

  const subjectOptions = useMemo(() => {
    const base = availableSubjects && availableSubjects.length ? availableSubjects : subjects;
    return Array.from(new Set([...base, ...deadlines.map(d => d.subject)])).filter(Boolean);
  }, [availableSubjects, deadlines]);

  useEffect(() => {
    let active = true;
    void fetchSubmissions()
      .then(list => {
        if (active) setSubmissions(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const visible = deadlines.filter(
    d => (subject === 'All subjects' || d.subject === subject) && (origin === 'All origins' || d.origin === origin)
  );

  function updateStatus(id: string, status: Deadline['status']) {
    setDeadlines(deadlines.map(d => (d.id === id ? { ...d, status } : d)));
  }

  const open = deadlines.filter(d => d.status !== 'Completed');
  const sorted = [...open].sort((a, b) => a.date.localeCompare(b.date));

  const todayIso = useMemo(() => getIsoDate(0), []);
  const dueSoonIso = useMemo(() => getIsoDate(2), []);
  const { startOfWeek, windowLabel } = useMemo(() => {
    const start = new Date();
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    const end = new Date(start);
    end.setDate(end.getDate() + 20);
    return {
      startOfWeek: start,
      windowLabel: `${start.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })} – ${end.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}`
    };
  }, []);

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
                  document.getElementById('planner')?.scrollIntoView({ behavior: 'smooth' });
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
          <Select value={subject} onChange={setSubject} options={['All subjects', ...subjectOptions]} label="Filter deadlines by subject" />
          <Select value={origin} onChange={setOrigin} options={['All origins', 'Teacher assigned', 'Personal']} label="Filter deadlines by origin" />
          <span className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-[#101625] border border-slate-200/70 dark:border-white/10 text-xs font-medium text-slate-600 dark:text-slate-300 shadow-2xs">
            <CalendarDays size={13} className="text-indigo-600 dark:text-indigo-400" />
            <span>{windowLabel}</span>
          </span>
        </div>
      </div>

      {/* Summary line */}
      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 flex-wrap gap-3 px-1">
        <div className="flex items-center gap-4">
          <strong className="text-slate-900 dark:text-white font-bold">{open.length} open deadlines</strong>
          <span className="text-amber-600 dark:text-amber-400 font-medium">{open.filter(d => d.date <= dueSoonIso).length} due soon</span>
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
                              : d.date <= dueSoonIso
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
                        <div className="mt-2 pt-2 border-t border-slate-50 dark:border-white/5 flex items-center justify-between gap-2">
                          <p className="text-[10px] text-slate-400 dark:text-slate-500 truncate">
                            {d.assignedBy ?? 'Teacher'} · {d.className ?? 'CS 2A'}
                          </p>
                          {(() => {
                            const sub = submissions.find(s => s.assignmentId === d.id);
                            if (sub?.status === 'graded') {
                              return (
                                <Badge tone="green">
                                  Graded {sub.score}/{sub.maxScore}
                                </Badge>
                              );
                            }
                            return (
                              <button
                                type="button"
                                onClick={() => setSubmittingFor(d)}
                                className="px-2 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[10px] font-semibold hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors flex items-center gap-1 shrink-0"
                              >
                                <Upload size={11} />
                                <span>{sub ? 'Resubmit' : 'Submit work'}</span>
                              </button>
                            );
                          })()}
                        </div>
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

      {/* Submission History & Rubric Feedback */}
      <Panel
        title="Submission history & feedback"
        subtitle="Submitted assignments, rubric scores, and teacher comments"
        action={<Badge tone="purple">{submissions.length} submissions</Badge>}
      >
        {submissions.length === 0 ? (
          <p className="text-xs text-slate-400 dark:text-slate-500 py-4 text-center">
            No assignment submissions yet. Click &quot;Submit work&quot; on any teacher-assigned deadline above.
          </p>
        ) : (
          <div className="space-y-3">
            {submissions.map(sub => (
              <div
                key={sub.assignmentId}
                className="p-3.5 rounded-xl border border-slate-100 dark:border-white/10 bg-slate-50/60 dark:bg-[#0c111d] space-y-2"
              >
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <strong className="block text-xs font-semibold text-slate-900 dark:text-white">
                      {sub.assignmentTitle} · {sub.subject}
                    </strong>
                    <small className="block text-[11px] text-slate-500 dark:text-slate-400">
                      {sub.className} {sub.fileName ? `· ${sub.fileName}` : ''}
                    </small>
                  </div>
                  <Badge tone={sub.status === 'graded' ? 'green' : 'amber'}>
                    {sub.status === 'graded' ? `Graded · ${sub.score}/${sub.maxScore}` : 'Submitted · Awaiting review'}
                  </Badge>
                </div>
                {sub.rubric.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                    {sub.rubric.map((r, idx) => (
                      <div key={idx} className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#101625] border border-slate-100 dark:border-white/10 text-[11px] flex items-center justify-between">
                        <span className="text-slate-600 dark:text-slate-300 truncate">{r.criterion}</span>
                        <strong className="font-mono text-indigo-600 dark:text-indigo-400 ml-2">
                          {r.score}/{r.max}
                        </strong>
                      </div>
                    ))}
                  </div>
                )}
                {sub.feedback && (
                  <p className="text-[11px] text-slate-700 dark:text-slate-300 bg-white dark:bg-[#101625] p-2.5 rounded-lg border border-slate-100 dark:border-white/10">
                    <strong className="font-semibold">Teacher feedback:</strong> {sub.feedback}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </Panel>

      {/* AI Planner Section */}
      <div id="planner">
        <PlannerPanel role="Student" notify={notify} />
      </div>

      {submittingFor && (
        <SubmissionModal
          deadline={submittingFor}
          existing={submissions.find(s => s.assignmentId === submittingFor.id)}
          onClose={() => setSubmittingFor(null)}
          onSubmitted={async () => {
            setSubmittingFor(null);
            setDeadlines(deadlines.map(x => (x.id === submittingFor.id ? { ...x, status: 'Completed' } : x)));
            const list = await fetchSubmissions().catch(() => submissions);
            setSubmissions(list);
          }}
          notify={notify}
        />
      )}

      {editing !== undefined && (
        <DeadlineModal
          deadline={editing}
          subjectOptions={subjectOptions}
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
  subjectOptions,
  close,
  save,
  remove
}: {
  deadline: Deadline | null;
  subjectOptions: string[];
  close: () => void;
  save: (d: Deadline) => void;
  remove?: () => void;
}) {
  const [form, setForm] = useState<Deadline>(
    deadline ?? {
      id: crypto.randomUUID(),
      title: '',
      subject: subjectOptions[0] || subjects[0],
      date: getIsoDate(2),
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
            options={Array.from(new Set([form.subject, ...subjectOptions])).filter(Boolean)}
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

function deadlineTime(value: string) {
  const [h, m] = value.split(':').map(Number);
  return (h % 12 || 12) + ':' + String(m).padStart(2, '0') + ' ' + (h < 12 ? 'AM' : 'PM');
}

function SubmissionModal({
  deadline,
  existing,
  onClose,
  onSubmitted,
  notify
}: {
  deadline: Deadline;
  existing?: AssignmentSubmission;
  onClose: () => void;
  onSubmitted: () => Promise<void>;
  notify: (msg: string) => void;
}) {
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!notes.trim() && !file) {
      notify('Add submission notes or attach a file.');
      return;
    }
    setBusy(true);
    try {
      let contentBase64 = '';
      if (file) {
        if (file.size > 8 * 1024 * 1024) {
          notify('Attachment must be smaller than 8 MB.');
          setBusy(false);
          return;
        }
        contentBase64 = arrayBufferToBase64(await file.arrayBuffer());
      }
      await submitAssignmentWork({
        assignmentId: deadline.id,
        notes: notes.trim(),
        fileName: file?.name ?? '',
        mimeType: file?.type ?? 'application/octet-stream',
        contentBase64
      });
      notify(`Submitted work for "${deadline.title}".`);
      await onSubmitted();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#101625] border border-slate-200 dark:border-white/10 shadow-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Submit Assignment</h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {deadline.title} · {deadline.subject}
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white">
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Submission notes / link</label>
            <textarea
              rows={3}
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="Summary of your solution, GitHub/Doc link, or answers..."
              className="w-full text-xs resize-none"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Attach file <span className="font-normal text-slate-400">(optional, max 8 MB)</span>
            </label>
            <input
              type="file"
              accept=".pdf,.txt,.doc,.docx,.png,.jpg,.zip"
              onChange={e => setFile(e.target.files?.[0] ?? null)}
              className="w-full text-xs"
            />
          </div>
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-white/10">
            <button type="button" onClick={onClose} className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-medium">
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
            >
              <CheckCircle2 size={13} />
              <span>{busy ? 'Submitting…' : 'Submit work'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function DeadlineCalendar({
  events
}: {
  events: { id: string; date: string; title: string; label?: string; onClick: () => void }[];
}) {
  const todayIso = useMemo(() => getIsoDate(0), []);
  const { startOfWeek, subtitle, monthLabel } = useMemo(() => {
    const start = new Date();
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    const end = new Date(start);
    end.setDate(end.getDate() + 20);
    const range = `${start.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })} – ${end.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}`;
    const m1 = start.toLocaleDateString('en-GB', { month: 'short' });
    const m2 = end.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
    const month = m1 === end.toLocaleDateString('en-GB', { month: 'short' }) ? m2 : `${m1} – ${m2}`;
    return {
      startOfWeek: start,
      subtitle: `${range} · Due dates at a glance`,
      monthLabel: month
    };
  }, []);

  return (
    <div className="space-y-4">
      <Panel
        title="Calendar"
        subtitle={subtitle}
        action={<small className="text-xs text-slate-400 font-mono">{monthLabel}</small>}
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
            const date = new Date(startOfWeek);
            date.setDate(startOfWeek.getDate() + i);
            const iso = date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
            const entries = events.filter(event => event.date === iso);
            const isToday = iso === todayIso;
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
