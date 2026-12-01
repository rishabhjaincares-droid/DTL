import { subjects } from '../src/data.ts';

export class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export function requireThat(condition, message, status = 400) {
  if (!condition) throw new ApiError(status, message);
}
function text(value, name, max = 120, blank = false) {
  requireThat(typeof value === 'string' && value.length <= max && (blank || value.trim().length > 0), `Invalid ${name}.`);
  return value;
}
export function identifier(value) {
  requireThat(typeof value === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(value), 'Invalid record ID.');
  return value;
}
export function list(value, name) {
  requireThat(Array.isArray(value) && value.length <= 500, `Invalid ${name} list.`);
  const ids = value.map(item => identifier(item?.id));
  requireThat(new Set(ids).size === ids.length, `Duplicate IDs in ${name}.`);
  return value;
}
export function dateTime(item, allowBlank = false) {
  requireThat(typeof item.date === 'string' && (allowBlank && item.date === '' || /^\d{4}-\d{2}-\d{2}$/.test(item.date) && Number.isFinite(Date.parse(item.date)) && new Date(item.date).toISOString().slice(0,10) === item.date), 'Invalid due date.');
  requireThat(typeof item.time === 'string' && (allowBlank && item.time === '' || /^([01]\d|2[0-3]):[0-5]\d$/.test(item.time)), 'Invalid due time.');
}
export function common(item, draft = false, allowedSubjects = subjects) {
  requireThat(item && typeof item === 'object' && !Array.isArray(item), 'Expected a record.');
  text(item.title, 'title', 120, draft);
  text(item.notes, 'notes', 10000, true);
  requireThat(typeof item.subject === 'string' && allowedSubjects.includes(item.subject), 'Unknown subject.');
  dateTime(item, draft);
}
export function deadline(item, allowedSubjects = subjects) {
  common(item, false, allowedSubjects); identifier(item.id);
  requireThat(['Personal','Teacher assigned'].includes(item.origin), 'Invalid deadline origin.');
  requireThat(['To do','In progress','Completed'].includes(item.status), 'Invalid deadline status.');
  requireThat(['Low','Medium','High'].includes(item.priority), 'Invalid priority.');
  const allowed = ['id','title','subject','notes','date','time','origin','status','priority','assignedBy','recipientIds','className'];
  requireThat(Object.keys(item).every(key => allowed.includes(key)), 'Unknown deadline field.');
  return item;
}
export function assignment(item, memberIds, draft = false, allowedSubjects = subjects) {
  common(item, draft, allowedSubjects);
  if (item.id !== undefined) identifier(item.id);
  if (!draft) identifier(item.id);
  requireThat(['Entire class','Selected students'].includes(item.audience), 'Invalid assignment audience.');
  requireThat(Array.isArray(item.recipientIds) && item.recipientIds.length <= memberIds.length && new Set(item.recipientIds).size === item.recipientIds.length && item.recipientIds.every(id => memberIds.includes(id)), 'Recipients must belong to this class.');
  requireThat(draft || item.audience !== 'Selected students' || item.recipientIds.length > 0, 'Select at least one student.');
  requireThat(typeof item.remind === 'boolean', 'Invalid reminder preference.');
  if (!draft) requireThat(typeof item.closed === 'boolean', 'Invalid assignment state.');
  const className = typeof item.className === 'string' && item.className.trim() ? item.className.trim().slice(0, 40) : 'CS 2A';
  return {
    ...(item.id !== undefined ? {id:item.id} : {}), title:item.title, subject:item.subject,
    notes:item.notes, date:item.date, time:item.time, audience:item.audience, className,
    recipientIds:item.audience === 'Entire class' ? [] : item.recipientIds, remind:item.remind,
    ...(!draft ? {closed:item.closed} : {}),
  };
}
export function task(item) {
  identifier(item.id); text(item.title, 'task title'); text(item.notes, 'task notes', 10000, true); dateTime(item);
  requireThat(['Grading','Lesson planning','Admin'].includes(item.category) && typeof item.done === 'boolean', 'Invalid personal task.');
  return {id:item.id,title:item.title,notes:item.notes,category:item.category,date:item.date,time:item.time,done:item.done};
}
