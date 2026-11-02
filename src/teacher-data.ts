import { subjects } from './data.ts';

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
  date: '2026-02-24', time: '23:59', audience: 'Entire class', recipientIds: [], remind: true,
};
export const initialTasks: PersonalTask[] = [
  { id: 'review', title: 'Review normalization submissions', notes: 'Grade the latest batch and leave feedback for students.', category: 'Grading', date: '2026-02-17', time: '15:00', done: false },
  { id: 'lesson', title: 'Prepare graph algorithms lesson plan', notes: 'Finalize examples, slides, and the practice set.', category: 'Lesson planning', date: '2026-02-18', time: '09:00', done: false },
  { id: 'archive', title: 'Archive Semester 3 papers', notes: 'Move last semester’s files to the shared archive folder.', category: 'Admin', date: '2026-02-16', time: '17:00', done: true },
];
export const initialAssignments: Assignment[] = [
  { ...defaultDraft, id: '1', title: 'Database normalization report', notes: 'Submit your 3NF schema and dependency diagrams.', date: '2026-02-17', submitted: 28, total: 42, closed: false },
  { ...defaultDraft, id: '8', title: 'Linked list implementation', notes: 'Source code and complexity notes submitted.', subject: subjects[0], date: '2026-02-14', submitted: 42, total: 42, closed: true },
  { ...defaultDraft, id: 'er', title: 'ER diagram exercise', date: '2026-02-12', time: '17:00', submitted: 40, total: 42, closed: true },
];

