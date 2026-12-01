import { useEffect, useRef, useState } from 'react';
import { dateLabel, students, subjects, getIsoDate } from './data';
import { defaultDraft, type Assignment, type AssignmentDraft, type PersonalTask } from './teacher-data';
import type { TeacherCourse, TeacherResources } from './backend';
import type { AcademicStudent } from './academic-data';
import { Badge, Heading, Icon, Panel, Select, Magnet, useTheme } from './ui';
import { DeadlineCalendar } from './Deadlines';
import { PlannerPanel } from './PlannerPanel';
import {
  CalendarDays,
  Sparkles,
  Plus,
  Send,
  MoreHorizontal,
  ChevronDown,
  Clock,
  X,
  Trash2,
  Users,
  CheckCircle2
} from 'lucide-react';

const source = '4-61156';

export function TeacherDeadlines({
  resources,
  flush,
  notify,
  classes = ['CS 2A'],
  courses = [],
  studentsList
}: {
  resources: TeacherResources;
  flush: () => void;
  notify: (message: string) => void;
  classes?: string[];
  courses?: TeacherCourse[];
  studentsList?: AcademicStudent[];
}) {
  const { tasks, setTasks, assignments, setAssignments, draft, setDraft } = resources;
  const [filter, setFilter] = useState('All');
  const [selectedClass, setSelectedClass] = useState('All classes');
  const [editingTask, setEditingTask] = useState<PersonalTask | null | undefined>();
  const formRef = useRef<HTMLFormElement>(null);

  const normClass = (v?: string) => (v || 'CS2A').replace(/\s+/g, '').toUpperCase();
  const availableClasses: string[] = [];
  const seenNorm = new Set<string>();
  for (const candidate of [
    ...courses.map(c => c.className),
    ...assignments.map(item => item.className || 'CS 2A'),
    ...classes
  ]) {
    const clean = (candidate || '').trim();
    if (!clean) continue;
    const key = normClass(clean);
    if (!seenNorm.has(key)) {
      seenNorm.add(key);
      availableClasses.push(clean);
    }
  }
  if (!availableClasses.length) availableClasses.push('CS 2A');

  const availableSubjects = Array.from(
    new Set([...subjects, ...courses.map(c => c.subject).filter(Boolean)])
  );

  const classFilterOptions = ['All classes', ...availableClasses];
  const rosterForRecipients =
    studentsList && studentsList.length > 0
      ? studentsList
      : students.map((s, idx) => ({ id: 'CS240' + (idx + 1), rollNo: 'CS240' + (idx + 1), name: s.name }));

  const shownAssignments = assignments.filter(item => {
    const statusMatch = filter === 'All' ? true : filter === 'Completed' ? item.closed : !item.closed;
    const classMatch = selectedClass === 'All classes' || normClass(item.className || 'CS 2A') === normClass(selectedClass);
    return statusMatch && classMatch;
  });

  const changeDraft = (value: Partial<AssignmentDraft>) => setDraft(current => ({ ...current, ...value }));
  const goTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  function publish() {
    if (!draft.title.trim() || !draft.date || !draft.time) return;
    if (draft.audience === 'Selected students' && !draft.recipientIds.length) {
      notify('Select at least one student before assigning this deadline.');
      return;
    }
    const id = draft.id ?? crypto.randomUUID();
    const previous = assignments.find(item => item.id === id);
    const assignment: Assignment = {
      ...draft,
      id,
      title: draft.title.trim(),
      closed: previous?.closed ?? false,
      submitted: previous?.submitted ?? 0,
      total: draft.audience === 'Entire class' ? 42 : draft.recipientIds.length
    };
    setAssignments(current => (previous ? current.map(item => (item.id === id ? assignment : item)) : [...current, assignment]));
    changeDraft({ id });
    notify(`Assignment changes queued for ${assignment.total} students. No notifications were sent.`);
  }

  function editAssignment(assignment: Assignment) {
    setDraft(assignment);
    goTo('assign-common-deadline');
    formRef.current?.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true });
  }

  const calendarEvents = [
    ...tasks
      .filter(task => !task.done)
      .map(task => ({
        id: task.id,
        date: task.date,
        title: task.title,
        label: task.category === 'Lesson planning' ? 'Lesson due' : task.title,
        onClick: () => setEditingTask(task)
      })),
    ...assignments
      .filter(item => !item.closed && (selectedClass === 'All classes' || (item.className || 'CS 2A') === selectedClass))
      .map(item => ({
        id: item.id,
        date: item.date,
        title: item.title,
        label: item.title,
        onClick: () => editAssignment(item)
      })),
    ...(!draft.id
      ? [
          {
            id: 'draft',
            date: draft.date,
            title: draft.title,
            label: 'Draft due date',
            onClick: () => goTo('assign-common-deadline')
          }
        ]
      : [])
  ];

  return (
    <div className="space-y-6">
      <Heading
        eyebrow="DEADLINES MANAGER"
        title="Set expectations. Keep everyone aligned."
        subtitle="Assign shared deadlines to a class or selected students, and organize your own work."
        action={
          <div className="flex items-center gap-3">
            <Magnet padding={10} magnetStrength={2}>
              <button
                className="px-4 py-2 rounded-xl bg-white dark:bg-[#101625] border border-slate-200/80 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5 text-xs font-semibold text-slate-700 dark:text-slate-300 shadow-2xs transition-all flex items-center gap-1.5"
                onClick={() => goTo('teacher-calendar')}
              >
                <CalendarDays size={14} className="text-indigo-600 dark:text-indigo-400" />
                <span>View calendar</span>
              </button>
            </Magnet>
            <Magnet padding={10} magnetStrength={2}>
              <button
                className="px-4 py-2 rounded-xl bg-white dark:bg-[#101625] border border-slate-200/80 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5 text-xs font-semibold text-slate-700 dark:text-slate-300 shadow-2xs transition-all flex items-center gap-1.5"
                onClick={() => goTo('teacher-planner')}
              >
                <Sparkles size={14} className="text-indigo-600 dark:text-indigo-400" />
                <span>AI Planner</span>
              </button>
            </Magnet>
          </div>
        }
      />

      <Panel
        title="Teacher personal deadlines"
        subtitle="Your own tasks, visible only to you"
        action={
          <Magnet padding={6} magnetStrength={2}>
            <button
              className="px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-semibold text-xs hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors flex items-center gap-1"
              onClick={() => setEditingTask(null)}
            >
              <Plus size={13} />
              <span>Add task</span>
            </button>
          </Magnet>
        }
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-2">
          {[false, true].map(done => (
            <section className="bg-slate-50/80 dark:bg-[#0c111d] rounded-2xl p-4 border border-slate-200/60 dark:border-white/10 space-y-3" key={String(done)}>
              <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300 pb-1">
                <span>{done ? 'Completed' : 'To do'}</span>
                <span className="px-2 py-0.5 rounded-full bg-white dark:bg-[#101625] text-slate-600 dark:text-slate-300 text-[11px] font-semibold border border-slate-200/50 dark:border-white/10">
                  {tasks.filter(task => task.done === done).length}
                </span>
              </div>

              <div className="space-y-3">
                {tasks
                  .filter(task => task.done === done)
                  .map(task => (
                    <article
                      className={`bg-white dark:bg-[#101625] rounded-xl border border-slate-200/80 dark:border-white/10 p-4 shadow-2xs transition-all ${
                        done ? 'opacity-70' : ''
                      }`}
                      key={task.id}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <Badge tone="purple">Personal</Badge>
                        <button
                          className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-md transition-colors"
                          aria-label={'Edit task: ' + task.title}
                          onClick={() => setEditingTask(task)}
                        >
                          <MoreHorizontal size={15} />
                        </button>
                      </div>

                      <label className="flex items-start gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={task.done}
                          onChange={() =>
                            setTasks(current =>
                              current.map(item => (item.id === task.id ? { ...item, done: !item.done } : item))
                            )
                          }
                          className="mt-0.5"
                        />
                        <strong
                          className={`text-xs font-semibold text-slate-900 dark:text-white leading-snug ${
                            done ? 'line-through text-slate-400 dark:text-slate-500' : ''
                          }`}
                        >
                          {task.title}
                        </strong>
                      </label>

                      {task.notes && <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2 pl-6 leading-relaxed">{task.notes}</p>}

                      <div className="mt-3 pt-3 border-t border-slate-100 dark:border-white/10 flex items-center justify-between text-[11px]">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300 font-medium text-[10px]">
                          {task.category}
                        </span>
                        <div
                          className={`flex items-center gap-1 font-medium ${
                            done ? 'text-emerald-600 dark:text-emerald-400' : task.id === 'review' ? 'text-amber-600 dark:text-amber-400 font-semibold' : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          <Clock size={12} />
                          <span>{done ? 'Completed today' : dateLabel(task.date) + ' · ' + formatTime(task.time)}</span>
                        </div>
                      </div>
                    </article>
                  ))}
                {!tasks.some(task => task.done === done) && (
                  <p className="text-center py-6 text-xs text-slate-400 dark:text-slate-500">No {done ? 'completed' : 'open'} tasks.</p>
                )}
              </div>
            </section>
          ))}
        </div>
      </Panel>

      {/* Assignment Creation Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Form (7 cols) */}
        <div className="lg:col-span-7">
          <Panel title="Assign a common deadline" subtitle="Students will see this on their personal deadlines board.">
            <form
              id="assign-common-deadline"
              ref={formRef}
              onSubmit={event => {
                event.preventDefault();
                publish();
              }}
              className="space-y-4"
            >
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Assignment title *</label>
                <input
                  required
                  maxLength={120}
                  value={draft.title}
                  onChange={event => changeDraft({ title: event.target.value })}
                  placeholder="e.g. Unit Test 2 Practice Problems"
                  className="w-full text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Subject *</label>
                <Select
                  label="Assignment subject"
                  value={availableSubjects.includes(draft.subject) ? draft.subject : availableSubjects[0]}
                  options={availableSubjects}
                  onChange={subject => changeDraft({ subject })}
                  className="w-full text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Instructions (optional)</label>
                <textarea
                  rows={3}
                  value={draft.notes}
                  onChange={event => changeDraft({ notes: event.target.value })}
                  placeholder="Add submission guidelines, required format or links..."
                  className="w-full text-xs resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Due date *</label>
                  <input
                    type="date"
                    required
                    value={draft.date}
                    onChange={event => changeDraft({ date: event.target.value })}
                    className="w-full text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Due time *</label>
                  <input
                    type="time"
                    required
                    value={draft.time}
                    onChange={event => changeDraft({ time: event.target.value })}
                    className="w-full text-xs"
                  />
                </div>
              </div>

              <fieldset className="p-4 rounded-xl bg-slate-50 dark:bg-[#0c111d] border border-slate-200/70 dark:border-white/10 space-y-3">
                <legend className="text-xs font-bold text-slate-900 dark:text-white px-1">Assign to *</legend>
                <div className="inline-flex items-center bg-white dark:bg-[#101625] p-1 rounded-xl border border-slate-200 dark:border-white/10 shadow-2xs">
                  {(['Entire class', 'Selected students'] as const).map(audience => (
                    <button
                      type="button"
                      key={audience}
                      className={`px-3 py-1 rounded-lg text-xs font-medium transition-all ${
                        draft.audience === audience
                          ? 'bg-indigo-600 text-white font-semibold shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                      onClick={() => changeDraft({ audience })}
                    >
                      {audience}
                    </button>
                  ))}
                </div>

                <Select
                  label="Class section"
                  value={draft.className || availableClasses[0]}
                  options={availableClasses}
                  onChange={className => changeDraft({ className })}
                  className="w-full text-xs"
                />

                {draft.audience === 'Entire class' ? (
                  <div className="p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/50 flex items-center justify-between text-xs text-indigo-900 dark:text-indigo-200">
                    <span className="font-medium">All enrolled students in {draft.className || availableClasses[0]}</span>
                    <Badge tone="purple">Selected</Badge>
                  </div>
                ) : (
                  <div className="max-h-48 overflow-y-auto p-3 rounded-xl bg-white dark:bg-[#101625] border border-slate-200/80 dark:border-white/10 space-y-2">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-2">Select from enrolled students:</p>
                    {rosterForRecipients.map(student => {
                      const id = student.id;
                      const displayRoll = student.rollNo || student.id;
                      return (
                        <label key={id} className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={draft.recipientIds.includes(id)}
                            onChange={event =>
                              changeDraft({
                                recipientIds: event.target.checked
                                  ? [...draft.recipientIds, id]
                                  : draft.recipientIds.filter(value => value !== id)
                              })
                            }
                          />
                          <span className="font-medium">
                            {student.name} <small className="text-slate-400 dark:text-slate-500 font-mono">({displayRoll})</small>
                          </span>
                        </label>
                      );
                    })}
                    <small className="block text-[11px] text-indigo-600 dark:text-indigo-400 font-semibold pt-1">
                      {draft.recipientIds.length} students selected
                    </small>
                  </div>
                )}
              </fieldset>

              <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.remind}
                  onChange={event => changeDraft({ remind: event.target.checked })}
                />
                <span>Notify students and remind them 1 day before due date</span>
              </label>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-white/10 flex-wrap gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      flush();
                      notify('Assignment draft save requested.');
                    }}
                    className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
                  >
                    Save draft
                  </button>
                  <Magnet padding={8} magnetStrength={2}>
                    <button className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-colors">
                      <Send size={13} />
                      <span>{draft.id ? 'Update deadline' : 'Assign deadline'}</span>
                    </button>
                  </Magnet>
                </div>
                {draft.id && (
                  <button
                    type="button"
                    className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                    onClick={() => setDraft({ ...defaultDraft, className: availableClasses[0], title: '', notes: '' })}
                  >
                    + Start a new assignment
                  </button>
                )}
              </div>
            </form>
          </Panel>
        </div>

        {/* Right Column (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          <Panel
            title="Published assignments"
            subtitle={`${selectedClass === 'All classes' ? 'All classes' : selectedClass} · Common deadlines`}
            action={
              <button className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline" onClick={() => { setFilter('All'); setSelectedClass('All classes'); }}>
                All →
              </button>
            }
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div className="inline-flex items-center bg-slate-100 dark:bg-white/10 p-1 rounded-xl text-xs">
                {['All', 'Active', 'Completed'].map(value => (
                  <button
                    key={value}
                    className={`px-3 py-1 rounded-lg font-medium transition-all ${
                      filter === value ? 'bg-white dark:bg-[#101625] text-slate-900 dark:text-white font-semibold shadow-2xs' : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                    onClick={() => setFilter(value)}
                  >
                    {value}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <Select
                  label="Class section"
                  value={selectedClass}
                  options={classFilterOptions}
                  onChange={setSelectedClass}
                />
                <small className="text-xs text-slate-400 dark:text-slate-500">{shownAssignments.length} assignments</small>
              </div>
            </div>

            <div className="space-y-3">
              {shownAssignments.map(assignment => (
                <article
                  className="p-3.5 rounded-xl border border-slate-100 dark:border-white/10 bg-slate-50/50 dark:bg-[#101625] space-y-2.5"
                  key={assignment.id}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <strong className="block text-xs font-semibold text-slate-900 dark:text-white">{assignment.title}</strong>
                      <small className="block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {assignment.className || 'CS 2A'} · {assignment.subject} · {dateLabel(assignment.date)}, {formatTime(assignment.time)}
                      </small>
                    </div>
                    <Badge tone={assignment.closed ? 'green' : 'amber'}>
                      {assignment.closed ? 'Closed' : assignment.date === getIsoDate(1) ? 'Due tomorrow' : 'Active'}
                    </Badge>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="flex-1 h-1.5 bg-slate-200 dark:bg-white/10 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          assignment.closed ? 'bg-emerald-600 dark:bg-emerald-500' : 'bg-indigo-600 dark:bg-indigo-500'
                        }`}
                        style={{
                          width: `${
                            (assignment.audience === 'Entire class'
                              ? Math.min(assignment.submitted, assignment.total) / assignment.total
                              : 0) * 100
                          }%`
                        }}
                      />
                    </div>
                    <small className="text-[10px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {assignment.audience === 'Entire class' ? Math.min(assignment.submitted, assignment.total) : 0} /{' '}
                      {assignment.total} submitted
                    </small>
                  </div>
                </article>
              ))}
            </div>
          </Panel>

          <div id="teacher-calendar">
            <DeadlineCalendar events={calendarEvents} />
          </div>

          <div id="teacher-planner">
            <PlannerPanel role="Teacher" notify={notify} />
          </div>
        </div>
      </div>

      {editingTask !== undefined && (
        <TaskEditor
          task={editingTask}
          close={() => setEditingTask(undefined)}
          save={task => {
            setTasks(current => (editingTask ? current.map(item => (item.id === task.id ? task : item)) : [...current, task]));
            setEditingTask(undefined);
            notify('Personal teaching task changes queued.');
          }}
          remove={
            editingTask
              ? () => {
                  setTasks(current => current.filter(item => item.id !== editingTask.id));
                  setEditingTask(undefined);
                  notify('Personal teaching task removal queued.');
                }
              : undefined
          }
        />
      )}
    </div>
  );
}

function formatTime(time: string) {
  const [hour, minute] = time.split(':').map(Number);
  return `${hour % 12 || 12}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
}

function TaskEditor({
  task,
  close,
  save,
  remove
}: {
  task: PersonalTask | null;
  close: () => void;
  save: (task: PersonalTask) => void;
  remove?: () => void;
}) {
  const [form, setForm] = useState<PersonalTask>(
    task ?? {
      id: crypto.randomUUID(),
      title: '',
      notes: '',
      category: 'Grading',
      date: getIsoDate(2),
      time: '15:00',
      done: false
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
      onClick={event => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-white/10">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">{task ? 'Edit personal task' : 'Add personal task'}</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Your teaching work, organized.</p>
        </div>
        <button
          aria-label="Close task dialog"
          className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
          onClick={close}
        >
          <X size={16} />
        </button>
      </div>

      <form
        onSubmit={event => {
          event.preventDefault();
          if (form.title.trim()) save({ ...form, title: form.title.trim() });
        }}
        className="p-5 space-y-4"
      >
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Task title *</label>
          <input
            required
            autoFocus
            maxLength={120}
            value={form.title}
            onChange={event => setForm({ ...form, title: event.target.value })}
            className="w-full text-xs"
            placeholder="e.g. Grade Unit Test 2 batch"
          />
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Category</label>
          <Select
            label="Task category"
            options={['Grading', 'Lesson planning', 'Admin']}
            value={form.category}
            onChange={category => setForm({ ...form, category })}
            className="w-full text-xs"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Due date *</label>
            <input
              type="date"
              required
              value={form.date}
              onChange={event => setForm({ ...form, date: event.target.value })}
              className="w-full text-xs"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Due time *</label>
            <input
              type="time"
              required
              value={form.time}
              onChange={event => setForm({ ...form, time: event.target.value })}
              className="w-full text-xs"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Task notes</label>
          <textarea
            value={form.notes}
            onChange={event => setForm({ ...form, notes: event.target.value })}
            rows={3}
            className="w-full text-xs resize-none"
            placeholder="Add relevant notes, rubrics, or reminders..."
          />
        </div>

        <div className="flex items-center justify-between pt-4 border-t border-slate-100 dark:border-white/10">
          {remove ? (
            <button
              type="button"
              onClick={remove}
              className="px-3 py-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-xl transition-colors flex items-center gap-1.5"
            >
              <Trash2 size={13} />
              <span>Delete task</span>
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
                Save task
              </button>
            </Magnet>
          </div>
        </div>
      </form>
    </dialog>
  );
}
