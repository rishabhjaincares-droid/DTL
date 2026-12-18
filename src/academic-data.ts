export const assessmentKinds = ['Test 1', 'Test 2', 'Course'] as const;
export const attendanceSlots = ['09:00–10:00 · Lecture', '11:00–12:00 · Practical', '14:00–15:00 · Tutorial'] as const;
export type Assessment = {
  id:string; subject:string; className?:string; kind:string; maxScore?:number; published:boolean;
  scores:Record<string,number|null>;
};
export type AttendanceSession = {
  id:string; subject:string; className?:string; date:string; slot:string;
  status?:'held'|'cancelled';
  sessionType?:'regular'|'extra'|'preponed'|'postponed';
  records:Record<string,boolean>;
};
export type SubjectRecord = {
  subject:string; code:string; credits:number; scores:(number|null)[];
  assessments?:{kind:string; score:number|null; maxScore:number}[];
  total:number; maximum:number; percent:number|null; grade:string; complete:boolean; change:number|null;
  attended:number; held:number; attendancePercent:number; recovery:number; skippable:number;
};
export type AcademicStudent = {
  id:string; rollNo?:string; name:string; className?:string; initials:string; subjects:SubjectRecord[];
  semesterAverage:number|null; totalEarned:number; totalPossible:number; sgpa:number|null;
  creditsEarned:number; passed:number; attended:number; held:number; attendancePercent:number;
  history:{date:string;subject:string;slot:string;present:boolean}[];
};
export type AcademicConfig = {
  maxScore: number;
  attendanceThreshold: number;
  creditsPerSubject: number;
  assessmentKinds: string[];
  gradeScale: { grade: string; minPercent: number; points: number }[];
};
export type AcademicSnapshot = {students:AcademicStudent[];teachableSubjects:string[];config?:AcademicConfig};
export function gradeFor(percent:number|null) {
  return percent===null?'—':percent>=90?'A+':percent>=80?'A':percent>=70?'B+':percent>=60?'B':percent>=50?'C':'F';
}
export function pointsFor(percent:number) {return percent>=90?10:percent>=80?9:percent>=70?8:percent>=60?7:percent>=50?6:0;}
export function attendanceSessionId(subjectIndex:number,date:string,slotIndex:number) {
  return `attendance-${subjectIndex}-${date}-${slotIndex}`;
}
