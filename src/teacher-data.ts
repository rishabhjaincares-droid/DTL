import { subjects, getIsoDate } from './data.ts';

export type PersonalTask = {
  id: string;
  title: string;
  notes: string;
  category: string;
  date: string;
  time: string;
  done: boolean;
};
export type AssignmentDraft = {
  id?: string;
  title: string;
  subject: string;
  className?: string;
  notes: string;
  date: string;
  time: string;
  audience: 'Entire class' | 'Selected students';
  recipientIds: string[];
  remind: boolean;
};
export type Assignment = AssignmentDraft & { id: string; closed: boolean; submitted: number; total: number };
export const defaultDraft: AssignmentDraft = {
  title: 'Indexing & query optimization', subject: subjects[1],
  notes: 'Analyze two query plans and explain how indexing improves execution time. Upload a PDF report.',
  date: getIsoDate(8), time: '23:59', audience: 'Entire class', recipientIds: [], remind: true,
};
export const initialTasks: PersonalTask[] = [
  { id: 'review', title: 'Review normalization submissions', notes: 'Grade the latest batch and leave feedback for students.', category: 'Grading', date: getIsoDate(1), time: '15:00', done: false },
  { id: 'lesson', title: 'Prepare graph algorithms lesson plan', notes: 'Finalize examples, slides, and the practice set.', category: 'Lesson planning', date: getIsoDate(2), time: '09:00', done: false },
  { id: 'archive', title: 'Archive Semester 3 papers', notes: 'Move last semester’s files to the shared archive folder.', category: 'Admin', date: getIsoDate(0), time: '17:00', done: true },
];
export const initialAssignments: Assignment[] = [
  { ...defaultDraft, id: '1', title: 'Database normalization report', notes: 'Submit your 3NF schema and dependency diagrams.', date: getIsoDate(1), submitted: 28, total: 42, closed: false },
  { ...defaultDraft, id: '8', title: 'Linked list implementation', notes: 'Source code and complexity notes submitted.', subject: subjects[0], date: getIsoDate(-2), submitted: 42, total: 42, closed: true },
  { ...defaultDraft, id: 'er', title: 'ER diagram exercise', date: getIsoDate(-4), time: '17:00', submitted: 40, total: 42, closed: true },
];

