import { useEffect, useRef, useState } from 'react';
import { dateLabel, students, subjects } from './data';
import { defaultDraft, type Assignment, type AssignmentDraft, type PersonalTask } from './teacher-data';
import type { TeacherResources } from './backend';
import { Badge, Heading, Icon, Panel, Select } from './ui';
import { DeadlineCalendar } from './Deadlines';

const source = '4-61156';

export function TeacherDeadlines({ resources, flush, notify }: {
  resources: TeacherResources;
  flush: () => void;
  notify: (message: string) => void;
}) {
  const {tasks,setTasks,assignments,setAssignments,draft,setDraft}=resources;
  const [filter, setFilter] = useState('All');
  const [editingTask, setEditingTask] = useState<PersonalTask | null | undefined>();
  const formRef = useRef<HTMLFormElement>(null);
  const shownAssignments = assignments.filter(item => filter === 'All' || (filter === 'Completed' ? item.closed : !item.closed));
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
      ...draft, id, title: draft.title.trim(), closed: previous?.closed ?? false,
      submitted: previous?.submitted ?? 0,
      total: draft.audience === 'Entire class' ? 42 : draft.recipientIds.length,
    };
    setAssignments(current => previous ? current.map(item => item.id === id ? assignment : item) : [...current, assignment]);
    changeDraft({ id });
    notify(`Assignment changes queued for ${assignment.total} students. No notifications were sent.`);
  }

  function editAssignment(assignment: Assignment) {
    setDraft(assignment);
    goTo('assign-common-deadline');
    formRef.current?.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true });
  }

  const calendarEvents = [
    ...tasks.filter(task => !task.done).map(task => ({ id: task.id, date: task.date, title: task.title, label: task.category === 'Lesson planning' ? 'Lesson due' : task.title, onClick: () => setEditingTask(task) })),
    ...assignments.filter(item => !item.closed).map(item => ({ id: item.id, date: item.date, title: item.title, label: item.title, onClick: () => editAssignment(item) })),
    ...(!draft.id ? [{ id: 'draft', date: draft.date, title: draft.title, label: 'Draft due date', onClick: () => goTo('assign-common-deadline') }] : []),
  ];
  return <div className="teacher-deadlines screen-stack">
    <Heading eyebrow="DEADLINES MANAGER" title="Set expectations. Keep everyone aligned."
      subtitle="Assign shared deadlines to a class or selected students, and organize your own work."
      action={<div className="button-row"><button onClick={() => goTo('teacher-calendar')}><Icon source={source} name="CalendarDays" />View calendar</button><button onClick={() => goTo('teacher-planner')}><Icon source={source} name="Sparkles" />AI Planner</button></div>} />

    <Panel title="Teacher personal deadlines" subtitle="Your own tasks, visible only to you" className="teacher-personal-panel"
      action={<button className="text-button" onClick={() => setEditingTask(null)}>+ Add task</button>}>
      <div className="teacher-task-board">{[false, true].map(done => <section className="board-column" key={String(done)}>
        <h2>{done ? 'Completed' : 'To do'}<span>{tasks.filter(task => task.done === done).length}</span></h2>
        {tasks.filter(task => task.done === done).map(task => <article className={'deadline-card teacher-task ' + (done ? 'task-completed' : '')} key={task.id}>
          <div className="card-top"><Badge>Personal</Badge><button className="ellipsis-button" aria-label={'Edit task: ' + task.title} onClick={() => setEditingTask(task)}><Icon source={source} name="Ellipsis" /></button></div>
          <label className="task-title"><input type="checkbox" checked={task.done} onChange={() => setTasks(current => current.map(item => item.id === task.id ? { ...item, done: !item.done } : item))} /><strong>{task.title}</strong></label>
          <p>{task.notes}</p><span className="subject-chip">{task.category}</span>
          <div className={'task-date ' + (done ? 'green-text' : task.id === 'review' ? 'amber-text' : '')}><Icon source={source} name={done ? 'CircleCheck' : task.id === 'review' ? 'CalendarDays1' : 'CalendarDays2'} />{done ? 'Completed today' : dateLabel(task.date) + ' · ' + formatTime(task.time)}</div>
          <small>Only visible to you</small>
        </article>)}
        {!tasks.some(task => task.done === done) && <p className="empty-state">No {done ? 'completed' : 'open'} tasks.</p>}
      </section>)}</div>
    </Panel>

    <div className="teacher-assignment-layout">
      <Panel title="Assign a common deadline" subtitle="Students will see this in their deadlines board.">
        <form id="assign-common-deadline" ref={formRef} onSubmit={event => { event.preventDefault(); publish(); }}>
          <label>Assignment title *<input required maxLength={120} value={draft.title} onChange={event => changeDraft({ title: event.target.value })} /></label>
          <label>Subject *<Select label="Assignment subject" value={draft.subject} options={subjects} onChange={subject => changeDraft({ subject })} /></label>
          <label>Instructions<textarea rows={4} value={draft.notes} onChange={event => changeDraft({ notes: event.target.value })} /></label>
          <div className="form-grid"><label>Due date *<input type="date" required value={draft.date} onChange={event => changeDraft({ date: event.target.value })} /></label><label>Due time *<input type="time" required value={draft.time} onChange={event => changeDraft({ time: event.target.value })} /></label></div>
          <fieldset className="audience-field"><legend>Assign to *</legend><div className="segmented">{(['Entire class', 'Selected students'] as const).map(audience => <button type="button" key={audience} aria-pressed={draft.audience === audience} className={draft.audience === audience ? 'selected' : ''} onClick={() => changeDraft({ audience })}>{audience}</button>)}</div>
            <div className="class-selector">CS 2A · Semester 4<Icon source={source} name="ChevronDown" /></div>
            {draft.audience === 'Entire class' ? <div className="callout purple audience-summary"><Icon source={source} name="UsersRound1" /><span className="grow">All 42 students in CS 2A</span><small>Selected</small></div> : <div className="student-picker"><p>Choose from the 8 demo roster students.</p>{students.map((student, index) => { const id = 'CS240' + (index + 1); return <label key={id} className="student-choice"><input type="checkbox" checked={draft.recipientIds.includes(id)} onChange={event => changeDraft({ recipientIds: event.target.checked ? [...draft.recipientIds, id] : draft.recipientIds.filter(value => value !== id) })} /><span>{student.name}<small>{id}</small></span></label>; })}<small>{draft.recipientIds.length} selected</small></div>}
          </fieldset>
          <label className="reminder-choice"><input type="checkbox" checked={draft.remind} onChange={event => changeDraft({ remind: event.target.checked })} /><span>Notify students and remind them 1 day before</span></label>
          <div className="button-row"><button type="button" onClick={() => { flush(); notify('Assignment draft save requested.'); }}>Save draft</button><button className="primary"><Icon source={source} name="Send" />{draft.id ? 'Update deadline' : 'Assign deadline'}</button></div>
          {draft.id && <button type="button" className="text-button" onClick={() => setDraft({ ...defaultDraft, title: '', notes: '' })}>+ Start a new assignment</button>}
          <p className="footnote">Shared deadlines are labeled “Teacher assigned” for students. Reminder preferences are stored; notification delivery is not connected yet.</p>
        </form>
      </Panel>

      <div className="stack teacher-assignment-right">
        <Panel title="Published assignments" subtitle="CS 2A · Your recent common deadlines" action={<button className="text-button" onClick={() => setFilter('All')}>All assignments →</button>}>
          <div className="published-toolbar"><div className="segmented">{['All', 'Active', 'Completed'].map(value => <button key={value} className={filter === value ? 'selected' : ''} onClick={() => setFilter(value)}>{value}</button>)}</div><small>{shownAssignments.length} assignments</small></div>
          {shownAssignments.map(assignment => <article className="published-assignment" key={assignment.id}>
            <div className="published-assignment-heading"><div className="grow"><strong>{assignment.title}</strong><small>{assignment.subject} · {dateLabel(assignment.date)}, {formatTime(assignment.time)}</small></div><Badge tone={assignment.closed ? 'green' : 'amber'}>{assignment.closed ? 'Closed' : assignment.date === '2026-02-17' ? 'Due tomorrow' : 'Active'}</Badge><details className="assignment-menu"><summary aria-label={'Actions for ' + assignment.title}><Icon source={source} name="Ellipsis1" /></summary><div><button onClick={event => { editAssignment(assignment); event.currentTarget.closest('details')?.removeAttribute('open'); }}>Edit assignment</button><button onClick={event => { setAssignments(current => current.map(item => item.id === assignment.id ? { ...item, closed: !item.closed } : item)); event.currentTarget.closest('details')?.removeAttribute('open'); }}>{assignment.closed ? 'Reopen' : 'Close'} assignment</button></div></details></div>
            <div className="submission-progress"><div className={'progress ' + (assignment.closed ? 'submission-complete' : '')}><i style={{ width: (assignment.audience === 'Entire class' ? Math.min(assignment.submitted, assignment.total) / assignment.total : 0) * 100 + '%' }} /></div><small>{assignment.audience === 'Entire class' ? Math.min(assignment.submitted, assignment.total) : 0} / {assignment.total} submitted</small><span className="class-chip">{assignment.audience === 'Entire class' ? 'CS 2A' : assignment.total + ' selected'}</span></div>
          </article>)}
          {!shownAssignments.length && <p className="empty-state">No {filter.toLowerCase()} assignments.</p>}
        </Panel>
        <div className="callout purple"><Icon source={source} name="UsersRound2" /><div><strong>One deadline, shared clarity</strong><p>Use Selected students for make-up work or extra practice. Only the students you choose will receive the assignment.</p></div></div>
        <div id="teacher-calendar"><DeadlineCalendar events={calendarEvents} /></div>
        <div id="teacher-planner"><div className="section-heading"><div><h2>AI Suggested Planner</h2><p>Balance grading, lesson preparation and class administration.</p></div><Badge>4 steps</Badge></div>
          <Panel className="teacher-planner-card"><div className="planner-intro"><span className="planner-icon"><Icon source={source} name="Sparkles1" /></span><div><h3>AI Planner</h3><p>Your personal tasks overlap this week. This suggested plan protects lesson-preparation time and splits grading into manageable batches.</p></div></div>
            {[
              ['16 Feb · 3:00–3:45 PM — Review submissions, batch 1', 'Personal · Grading · Start reviewing already-submitted normalization reports.', 'Personal'],
              ['17 Feb · 10:00–10:45 AM — Finish review & feedback', 'Personal · Due 17 Feb, 3:00 PM · Finish the remaining review batch.', 'Personal'],
              ['17 Feb · 4:00–5:00 PM — Prepare graph algorithms lesson', 'Personal · Due 18 Feb, 9:00 AM · Finalize examples, slides and practice set.', 'Personal'],
              ['18 Feb · 11:00–11:30 AM — Review assignment draft', 'Class administration · Check the indexing task before assigning it.', 'Class'],
            ].map(([title, note, tag], index) => <div className="planner-row" key={title}><span className={'avatar small ' + (index > 1 ? 'blue' : '')}>{index + 1}</span><div className="grow"><strong>{title}</strong><small>{note}</small></div><Badge tone={index > 1 ? 'blue' : 'purple'}>{tag}</Badge></div>)}
            <div className="callout purple"><Icon source={source} name="Clock" /><div><strong>Recommended rhythm</strong><p>Keep a short break between grading batches. Review and adjust this plan around your teaching schedule.</p></div></div><p className="footnote">Reference planning example · Live AI scheduling is not connected.</p>
          </Panel>
        </div>
      </div>
    </div>
    {editingTask !== undefined && <TaskEditor task={editingTask} close={() => setEditingTask(undefined)} save={task => { setTasks(current => editingTask ? current.map(item => item.id === task.id ? task : item) : [...current, task]); setEditingTask(undefined); notify('Personal teaching task changes queued.'); }} remove={editingTask ? () => { setTasks(current => current.filter(item => item.id !== editingTask.id)); setEditingTask(undefined); notify('Personal teaching task removal queued.'); } : undefined} />}
  </div>;
}

function formatTime(time: string) {
  const [hour, minute] = time.split(':').map(Number);
  return `${hour % 12 || 12}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
}

function TaskEditor({ task, close, save, remove }: { task: PersonalTask | null; close: () => void; save: (task: PersonalTask) => void; remove?: () => void }) {
  const [form, setForm] = useState<PersonalTask>(task ?? { id: crypto.randomUUID(), title: '', notes: '', category: 'Grading', date: '2026-02-18', time: '15:00', done: false });
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => { const dialog = dialogRef.current; dialog?.showModal(); return () => dialog?.close(); }, []);
  return <dialog ref={dialogRef} className="deadline-modal" aria-labelledby="teacher-task-title" onCancel={close} onClick={event => { if (event.target === event.currentTarget) close(); }}>
    <div className="modal-heading"><div><h2 id="teacher-task-title">{task ? 'Edit personal task' : 'Add personal task'}</h2><p>Your teaching work, organized.</p></div><button aria-label="Close task dialog" className="icon-button" onClick={close}>×</button></div>
    <form onSubmit={event => { event.preventDefault(); if (form.title.trim()) save({ ...form, title: form.title.trim() }); }}>
      <label>Task title *<input required autoFocus maxLength={120} value={form.title} onChange={event => setForm({ ...form, title: event.target.value })} /></label>
      <label>Category<Select label="Task category" options={['Grading', 'Lesson planning', 'Admin']} value={form.category} onChange={category => setForm({ ...form, category })} /></label>
      <div className="form-grid"><label>Task due date *<input type="date" required value={form.date} onChange={event => setForm({ ...form, date: event.target.value })} /></label><label>Task due time *<input type="time" required value={form.time} onChange={event => setForm({ ...form, time: event.target.value })} /></label></div>
      <label>Task notes<textarea value={form.notes} onChange={event => setForm({ ...form, notes: event.target.value })} /></label>
      <div className="modal-footer">{remove && <button className="danger-button" type="button" onClick={remove}>Delete task</button>}<span className="grow" /><button type="button" onClick={close}>Cancel</button><button className="primary">Save task</button></div>
    </form>
  </dialog>;
}
