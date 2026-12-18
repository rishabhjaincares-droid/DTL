import { useCallback, useEffect, useRef, useState } from 'react';
import type { Deadline } from './data';
import type { Assignment, AssignmentDraft, PersonalTask } from './teacher-data';
import type { AcademicSnapshot, Assessment, AttendanceSession } from './academic-data';

export type TeacherCourse = {
  id: string;
  subject: string;
  className: string;
  joinCode: string;
  isOpen: boolean;
  enrolledCount: number;
  pendingCount: number;
  createdAt: number;
};

export type StudentCourse = {
  courseId: string;
  subject: string;
  className: string;
  teacherName: string;
  status: 'pending' | 'approved' | 'rejected';
  requestedAt: number;
  respondedAt: number | null;
};

export type PendingRequest = {
  courseId: string;
  studentId: string;
  studentName: string;
  subject: string;
  className: string;
  requestedAt: number;
};

export type InstituteInfo = {
  id: string;
  name: string;
  code: string;
  emailDomain: string;
  teacherJoinCode?: string;
  studentCount?: number;
  teacherCount?: number;
  courseCount?: number;
};

export type Workspace = {
  revision:number;
  user:{id:string;role:'Student'|'Teacher';name:string;rollNo?:string;instituteId?:string};
  institute?: InstituteInfo | null;
  deadlines:Deadline[];
  assignments:Assignment[];
  tasks:PersonalTask[];
  draft:AssignmentDraft|null;
  courses?: (TeacherCourse | StudentCourse)[];
  classes?: string[];
  subjects?: string[];
  academics:AcademicSnapshot;
  attendanceSessions:AttendanceSession[];
  assessments:Assessment[];
};
type Resource = 'deadlines'|'assignments'|'tasks'|'draft'|'attendanceSessions'|'assessments';
type Changes = Partial<Pick<Workspace,Resource>>;
export type ResourceSetter<T> = (value:T|((current:T)=>T))=>void;
export type TeacherResources = {
  tasks:PersonalTask[];setTasks:ResourceSetter<PersonalTask[]>;
  assignments:Assignment[];setAssignments:ResourceSetter<Assignment[]>;
  draft:AssignmentDraft;setDraft:ResourceSetter<AssignmentDraft>;
};
export type AcademicResources = {
  data:AcademicSnapshot;
  attendanceSessions:AttendanceSession[];
  assessments:Assessment[];
  setAttendanceSessions:ResourceSetter<AttendanceSession[]>;
  setAssessments:ResourceSetter<Assessment[]>;
};
class RequestError extends Error {constructor(message:string,readonly status=0){super(message);}}
async function request<T>(path:string,token?:string,body?:unknown,signal?:AbortSignal):Promise<T>{
  let response:Response;
  const timeout=AbortSignal.timeout(10000);
  const requestSignal=signal?AbortSignal.any([signal,timeout]):timeout;
  try {response=await fetch('/api'+path,{method:body===undefined?'GET':path==='/workspace'?'PATCH':'POST',headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:requestSignal});}
  catch(error){if(signal?.aborted)throw error;throw new RequestError('Cannot reach the backend. Start it with npm run dev:api, then retry.');}
  let data:unknown;
  try{data=await response.json();}catch{throw new RequestError('The backend returned an unexpected response.',response.status);}
  if(response.status===401)window.dispatchEvent(new Event('scholarly:unauthorized'));
  if(!response.ok)throw new RequestError((data as {error?:string}).error??'The request failed.',response.status);
  return data as T;
}

export function useBackendWorkspace(role:'Student'|'Teacher'){
  const [workspace,setWorkspace]=useState<Workspace|null>(null);
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');
  const [conflict,setConflict]=useState(false);
  const base=useRef<Workspace|null>(null);
  const view=useRef<Workspace|null>(null);
  const pending=useRef<Changes>({});
  const busy=useRef(false);
  const failed=useRef(false);
  const generation=useRef(0);
  const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const flushRef=useRef<()=>void>(()=>{});
  const [reloadKey,setReloadKey]=useState(0);

  useEffect(()=>{
    const epoch=++generation.current;
    const controller=new AbortController();
    clearTimeout(timer.current);pending.current={};busy.current=false;failed.current=false;
    base.current=null;view.current=null;
    setWorkspace(null);setLoading(true);setSaving(false);setError('');setConflict(false);
    void (async()=>{
      try{
        const data=await request<Workspace>('/workspace',undefined,undefined,controller.signal);
        if(generation.current!==epoch||controller.signal.aborted)return;
        base.current=data;view.current=data;setWorkspace(data);
      }catch(problem){if(!controller.signal.aborted)setError(problem instanceof Error?problem.message:'Could not load the workspace.');}
      finally{if(!controller.signal.aborted)setLoading(false);}
    })();
    return()=>{controller.abort();clearTimeout(timer.current);};
  },[role,reloadKey]);

  const flush=useCallback(async()=>{
    if(busy.current||failed.current||!base.current||!Object.keys(pending.current).length)return;
    const epoch=generation.current;
    const changes=pending.current;pending.current={};busy.current=true;setSaving(true);
    try{
      const result=await request<Workspace>('/workspace',undefined,{revision:base.current.revision,changes});
      if(generation.current!==epoch)return;
      base.current=result;view.current={...result,...pending.current};setWorkspace(view.current);
      setError('');setConflict(false);
      try{localStorage.removeItem('scholarly:unsaved-backend:'+role);}catch{/* ignore */}
    }catch(problem){
      if(generation.current!==epoch)return;
      pending.current={...changes,...pending.current};failed.current=true;
      setError(problem instanceof Error?problem.message:'Changes could not be saved.');
      setConflict(problem instanceof RequestError&&problem.status===409);
      // Keep a recovery copy rather than silently discarding unsaved edits.
      try{localStorage.setItem('scholarly:unsaved-backend:'+role,JSON.stringify(pending.current));}catch{/* The onscreen edits remain available. */}
    }finally{
      if(generation.current===epoch){busy.current=false;if(!failed.current&&Object.keys(pending.current).length)void flushRef.current();else setSaving(false);}
    }
  },[role]);
  flushRef.current=()=>void flush();

  const setResource=useCallback(<K extends Resource>(key:K,value:Workspace[K]|((current:Workspace[K])=>Workspace[K]))=>{
    if(!view.current||view.current.user.role!==role||failed.current)return;
    const next=typeof value==='function'?(value as (current:Workspace[K])=>Workspace[K])(view.current[key]):value;
    pending.current={...pending.current,[key]:next};
    view.current={...view.current,[key]:next};setWorkspace(view.current);setSaving(true);
    clearTimeout(timer.current);
    timer.current=setTimeout(()=>void flushRef.current(),key==='draft'?250:0);
  },[role]);

  useEffect(()=>{const warn=(event:BeforeUnloadEvent)=>{if(busy.current||Object.keys(pending.current).length){event.preventDefault();}};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[]);
  const ready=!loading&&workspace?.user.role===role;
  return {
    workspace,ready,loading,saving,error,conflict,
    reload:()=>setReloadKey(value=>value+1),
    retry:()=>{failed.current=false;setError('');void flushRef.current();},
    flush:()=>{clearTimeout(timer.current);void flushRef.current();},
    setDeadlines:(value:Deadline[]|((current:Deadline[])=>Deadline[]))=>setResource('deadlines',value),
    academic:ready&&workspace?{
      data:workspace.academics,attendanceSessions:workspace.attendanceSessions,assessments:workspace.assessments,
      setAttendanceSessions:(value:AttendanceSession[]|((current:AttendanceSession[])=>AttendanceSession[]))=>setResource('attendanceSessions',value),
      setAssessments:(value:Assessment[]|((current:Assessment[])=>Assessment[]))=>setResource('assessments',value),
    } satisfies AcademicResources:null,
    teacher:ready&&workspace?.draft?{
      tasks:workspace.tasks,setTasks:(value:PersonalTask[]|((current:PersonalTask[])=>PersonalTask[]))=>setResource('tasks',value),
      assignments:workspace.assignments,setAssignments:(value:Assignment[]|((current:Assignment[])=>Assignment[]))=>setResource('assignments',value),
      draft:workspace.draft,setDraft:(value:AssignmentDraft|((current:AssignmentDraft)=>AssignmentDraft))=>setResource('draft',value as AssignmentDraft|((current:AssignmentDraft|null)=>AssignmentDraft)),
    } satisfies TeacherResources:null,
  };
}

export async function joinCourse(code: string): Promise<StudentCourse> {
  return request<StudentCourse>('/courses/join', undefined, { code });
}

export async function fetchPendingRequests(): Promise<PendingRequest[]> {
  return request<PendingRequest[]>('/courses/pending');
}

export async function respondCourseRequest(courseId: string, studentId: string, action: 'approve' | 'reject'): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>('/courses/respond', undefined, { courseId, studentId, action });
}

export async function regenerateCourseCode(courseId: string): Promise<{ courseId: string; joinCode: string }> {
  return request<{ courseId: string; joinCode: string }>('/courses/regenerate-code', undefined, { courseId });
}

export async function toggleCourseOpen(courseId: string, isOpen: boolean): Promise<{ courseId: string; isOpen: boolean }> {
  return request<{ courseId: string; isOpen: boolean }>('/courses/toggle-open', undefined, { courseId, isOpen });
}

export type StudyMaterial = {
  id: string;
  teacherId: string;
  teacherName: string;
  subject: string;
  className: string;
  title: string;
  description: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  createdAt: number;
};

export async function createCourse(subject: string, className: string): Promise<TeacherCourse> {
  return request<TeacherCourse>('/courses/create', undefined, { subject, className });
}

export async function fetchStudyMaterials(): Promise<StudyMaterial[]> {
  return request<StudyMaterial[]>('/materials');
}

export async function uploadStudyMaterial(payload: {
  title: string;
  subject: string;
  className: string;
  description: string;
  fileName: string;
  mimeType: string;
  contentBase64: string;
}): Promise<StudyMaterial> {
  return request<StudyMaterial>('/materials', undefined, payload);
}

export async function deleteStudyMaterial(id: string): Promise<{ ok: boolean }> {
  const timeout = AbortSignal.timeout(10000);
  let response: Response;
  try {
    response = await fetch(`/api/materials/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      signal: timeout,
    });
  } catch (error) {
    throw new RequestError('Cannot reach the backend. Start it with npm run dev:api, then retry.');
  }
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) window.dispatchEvent(new Event('scholarly:unauthorized'));
  if (!response.ok) throw new RequestError((data as { error?: string }).error ?? 'Delete failed.', response.status);
  return data as { ok: boolean };
}

export async function downloadStudyMaterial(id: string, fileName: string): Promise<void> {
  const timeout = AbortSignal.timeout(60000);
  let response: Response;
  try {
    response = await fetch(`/api/materials/${encodeURIComponent(id)}/download`, { signal: timeout });
  } catch (error) {
    throw new RequestError('Cannot reach the backend. Start it with npm run dev:api, then retry.');
  }
  if (response.status === 401) window.dispatchEvent(new Event('scholarly:unauthorized'));
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new RequestError((data as { error?: string }).error ?? 'Download failed.', response.status);
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export type ServerPaper = {
  id: string;
  teacherId?: string;
  teacherName?: string;
  subject: string;
  className: string;
  title: string;
  year: string;
  type: 'Previous year' | 'Recent test';
  completed: boolean;
  released: boolean;
  file?: string;
  fileSize?: number;
  createdAt?: number;
};

export async function fetchPapers(): Promise<ServerPaper[]> {
  return request<ServerPaper[]>('/papers');
}

export async function uploadPaper(payload: {
  title: string;
  subject: string;
  className: string;
  year: string;
  type: 'Previous year' | 'Recent test';
  completed: boolean;
  released: boolean;
  fileName: string;
  contentBase64: string;
}): Promise<ServerPaper> {
  return request<ServerPaper>('/papers', undefined, payload);
}

export async function updatePaperRelease(
  id: string,
  patch: { completed?: boolean; released?: boolean }
): Promise<ServerPaper> {
  const response = await fetch(`/api/papers/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
    signal: AbortSignal.timeout(10000)
  });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) window.dispatchEvent(new Event('scholarly:unauthorized'));
  if (!response.ok) throw new RequestError((data as { error?: string }).error ?? 'Could not update paper.', response.status);
  return data as ServerPaper;
}

export async function downloadPaperFile(id: string, fileName: string, download: boolean): Promise<void> {
  const response = await fetch(`/api/papers/${encodeURIComponent(id)}/download${download ? '' : '?inline=1'}`, {
    signal: AbortSignal.timeout(60000)
  });
  if (response.status === 401) window.dispatchEvent(new Event('scholarly:unauthorized'));
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new RequestError((data as { error?: string }).error ?? 'Could not download question paper.', response.status);
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  if (download) a.download = fileName;
  else {
    a.target = '_blank';
    a.rel = 'noopener';
  }
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export async function fetchPaperReview(paperId: string): Promise<{ paperId: string; scores: number[] | null }> {
  return request<{ paperId: string; scores: number[] | null }>(`/papers/${encodeURIComponent(paperId)}/review`);
}

export async function savePaperReview(paperId: string, scores: number[]): Promise<{ paperId: string; scores: number[] }> {
  const response = await fetch(`/api/papers/${encodeURIComponent(paperId)}/review`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scores }),
    signal: AbortSignal.timeout(10000)
  });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) window.dispatchEvent(new Event('scholarly:unauthorized'));
  if (!response.ok) throw new RequestError((data as { error?: string }).error ?? 'Could not save review.', response.status);
  return data as { paperId: string; scores: number[] };
}

export type QuizQuestion = {
  topic: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
};

export type GeneratedQuiz = {
  available?: boolean;
  reason?: string;
  subject: string;
  topic: string;
  engine: string;
  model: string;
  questions: QuizQuestion[];
};

export type QuizMastery = {
  recentAttempts: { subject: string; topic: string; score: number; total: number; percent: number; createdAt: number }[];
  bySubject: Record<string, { masteryPercent: number; attempts: number; weakTopics: string[] }>;
};

export async function fetchQuizMastery(): Promise<QuizMastery> {
  return request<QuizMastery>('/quiz/mastery');
}

export async function generateMicroQuiz(subject: string, topic = ''): Promise<GeneratedQuiz> {
  return request<GeneratedQuiz>('/quiz/generate', undefined, { subject, topic });
}

export async function submitQuizAttempt(
  subject: string,
  topic: string,
  score: number,
  total: number
): Promise<{ ok: boolean; percent: number; mastery: QuizMastery }> {
  return request<{ ok: boolean; percent: number; mastery: QuizMastery }>('/quiz/attempt', undefined, {
    subject,
    topic,
    score,
    total
  });
}

export async function updateStudentRollNo(
  studentId: string,
  rollNo: string
): Promise<{ ok: boolean; studentId: string; rollNo: string }> {
  const response = await fetch(`/api/students/${encodeURIComponent(studentId)}/roll-no`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rollNo }),
    signal: AbortSignal.timeout(10000)
  });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) window.dispatchEvent(new Event('scholarly:unauthorized'));
  if (!response.ok) {
    throw new RequestError((data as { error?: string }).error ?? 'Could not update roll number.', response.status);
  }
  return data as { ok: boolean; studentId: string; rollNo: string };
}

export async function updateStudentClass(
  studentId: string,
  className: string
): Promise<{ ok: boolean; studentId: string; className: string }> {
  const response = await fetch(`/api/students/${encodeURIComponent(studentId)}/class`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ className }),
    signal: AbortSignal.timeout(10000)
  });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) window.dispatchEvent(new Event('scholarly:unauthorized'));
  if (!response.ok) {
    throw new RequestError((data as { error?: string }).error ?? 'Could not update student class.', response.status);
  }
  return data as { ok: boolean; studentId: string; className: string };
}

export type CourseRosterStudent = {
  id: string;
  name: string;
  rollNo: string;
  className: string;
  enrolledAt: number | null;
};

export async function fetchCourseStudents(courseId: string): Promise<CourseRosterStudent[]> {
  return request<CourseRosterStudent[]>(`/courses/${encodeURIComponent(courseId)}/students`);
}

export async function approveAllCourseRequests(): Promise<{ ok: boolean; approvedCount: number }> {
  return request<{ ok: boolean; approvedCount: number }>('/courses/respond-all', undefined, {});
}

export async function updateAcademicConfig(payload: {
  maxScore?: number;
  attendanceThreshold?: number;
  creditsPerSubject?: number;
}): Promise<import('./academic-data').AcademicConfig> {
  const response = await fetch('/api/academics/config', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10000)
  });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) window.dispatchEvent(new Event('scholarly:unauthorized'));
  if (!response.ok) throw new RequestError((data as { error?: string }).error ?? 'Could not save academic config.', response.status);
  return data as import('./academic-data').AcademicConfig;
}

export type RubricItem = { criterion: string; score: number; max: number };

export type AssignmentSubmission = {
  assignmentId: string;
  assignmentTitle: string;
  subject: string;
  className: string;
  teacherName?: string;
  studentId: string;
  studentName?: string;
  rollNo?: string;
  status: 'submitted' | 'graded';
  notes: string;
  fileName: string;
  fileSize: number;
  score: number | null;
  maxScore: number;
  rubric: RubricItem[];
  feedback: string;
  submittedAt: number;
  gradedAt: number | null;
};

export async function fetchSubmissions(): Promise<AssignmentSubmission[]> {
  return request<AssignmentSubmission[]>('/submissions');
}

export async function submitAssignmentWork(payload: {
  assignmentId: string;
  notes: string;
  fileName?: string;
  mimeType?: string;
  contentBase64?: string;
}): Promise<{ ok: boolean; assignmentId: string; status: string; submittedAt: number }> {
  return request('/submissions', undefined, payload);
}

export async function gradeAssignmentSubmission(
  assignmentId: string,
  studentId: string,
  payload: { score: number; maxScore: number; rubric: RubricItem[]; feedback: string }
): Promise<{ ok: boolean }> {
  const response = await fetch(`/api/submissions/${encodeURIComponent(assignmentId)}/${encodeURIComponent(studentId)}/grade`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10000)
  });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) window.dispatchEvent(new Event('scholarly:unauthorized'));
  if (!response.ok) throw new RequestError((data as { error?: string }).error ?? 'Could not grade submission.', response.status);
  return data as { ok: boolean };
}

export async function downloadSubmissionAttachment(assignmentId: string, studentId: string, fileName: string): Promise<void> {
  const response = await fetch(
    `/api/submissions/${encodeURIComponent(assignmentId)}/${encodeURIComponent(studentId)}/download`,
    { signal: AbortSignal.timeout(60000) }
  );
  if (response.status === 401) window.dispatchEvent(new Event('scholarly:unauthorized'));
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new RequestError((data as { error?: string }).error ?? 'Download failed.', response.status);
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export type ServerNotification = {
  id: string;
  kind: string;
  title: string;
  detail: string;
  dest: string;
  read: boolean;
  createdAt: number;
};

export async function fetchNotifications(): Promise<ServerNotification[]> {
  return request<ServerNotification[]>('/notifications');
}

export async function markNotificationRead(id?: string): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>('/notifications/read', undefined, { id });
}

export type TeacherIntervention = {
  id: string;
  studentId: string;
  studentName: string;
  rollNo: string;
  subject: string;
  note: string;
  followUpDate: string;
  status: 'open' | 'checked_in' | 'resolved';
  outcome: string;
  createdAt: number;
  updatedAt: number;
};

export async function fetchInterventions(): Promise<TeacherIntervention[]> {
  return request<TeacherIntervention[]>('/interventions');
}

export async function createIntervention(payload: {
  studentId: string;
  subject: string;
  note: string;
  followUpDate: string;
}): Promise<TeacherIntervention> {
  return request<TeacherIntervention>('/interventions', undefined, payload);
}

export async function updateIntervention(
  id: string,
  payload: { status?: 'open' | 'checked_in' | 'resolved'; outcome?: string; followUpDate?: string }
): Promise<{ ok: boolean }> {
  const response = await fetch(`/api/interventions/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10000)
  });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) window.dispatchEvent(new Event('scholarly:unauthorized'));
  if (!response.ok) throw new RequestError((data as { error?: string }).error ?? 'Could not update intervention.', response.status);
  return data as { ok: boolean };
}

export type ClassMisconception = {
  subject: string;
  topic: string;
  attempts: number;
  avgPercent: number;
  strugglingCount: number;
};

export async function fetchClassMisconceptions(): Promise<ClassMisconception[]> {
  return request<ClassMisconception[]>('/analytics/misconceptions');
}

export type ChatChannel = {
  id: string;
  slug: string;
  name: string;
  scope: 'common' | 'year' | 'stream' | 'class' | 'group' | 'project';
  scopeValue: string;
  description: string;
  inviteCode?: string | null;
  isPrivate?: boolean;
  createdBy?: string | null;
  pinnedMessageId?: string | null;
  isMember?: boolean;
  memberCount?: number;
  messageCount: number;
};

export type ChatReaction = {
  emoji: string;
  count: number;
  reactedByMe: boolean;
};

export type ChatMessage = {
  id: string;
  channelId: string;
  senderId: string;
  senderName: string;
  senderRoll: string;
  senderRole: 'Student' | 'Teacher';
  body: string;
  replyToId: string | null;
  reactions?: ChatReaction[];
  createdAt: number;
};

export async function fetchChatChannels(): Promise<ChatChannel[]> {
  return request<ChatChannel[]>('/chat/channels');
}

export async function createChatChannel(payload: {
  scope: 'group' | 'project' | 'year' | 'stream' | 'class';
  scopeValue: string;
  name?: string;
  description?: string;
  isPrivate?: boolean;
}): Promise<ChatChannel> {
  return request<ChatChannel>('/chat/channels', undefined, payload);
}

export async function joinChatByCode(code: string): Promise<ChatChannel> {
  return request<ChatChannel>('/chat/join', undefined, { code });
}

export async function leaveChatChannel(channelId: string): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>('/chat/leave', undefined, { channelId });
}

export async function regenerateChatInviteCode(channelId: string): Promise<{ channelId: string; inviteCode: string }> {
  return request<{ channelId: string; inviteCode: string }>('/chat/regenerate-code', undefined, { channelId });
}

export async function deleteChatChannel(channelId: string): Promise<{ ok: boolean }> {
  const response = await fetch(`/api/chat/channels/${encodeURIComponent(channelId)}`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(10000)
  });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) window.dispatchEvent(new Event('scholarly:unauthorized'));
  if (!response.ok) throw new RequestError((data as { error?: string }).error ?? 'Could not delete channel.', response.status);
  return data as { ok: boolean };
}

export async function pinChatMessage(channelId: string, messageId: string | null): Promise<{ channelId: string; pinnedMessageId: string | null }> {
  return request<{ channelId: string; pinnedMessageId: string | null }>('/chat/pin', undefined, { channelId, messageId });
}

export async function toggleChatReaction(messageId: string, emoji: string): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>('/chat/reactions', undefined, { messageId, emoji });
}

export async function fetchInstitutes(): Promise<InstituteInfo[]> {
  return request<InstituteInfo[]>('/institutes');
}

export async function createInstitute(payload: {
  name: string;
  code: string;
  emailDomain?: string;
  becomeTeacher?: boolean;
}): Promise<InstituteInfo> {
  return request<InstituteInfo>('/institutes', undefined, payload);
}

export async function joinInstituteByCode(code: string): Promise<{ ok: boolean; institute: InstituteInfo; role: 'Student' | 'Teacher' }> {
  return request<{ ok: boolean; institute: InstituteInfo; role: 'Student' | 'Teacher' }>('/institutes/join', undefined, { code });
}

export async function regenerateInstituteTeacherCode(): Promise<{ instituteId: string; teacherJoinCode: string }> {
  return request<{ instituteId: string; teacherJoinCode: string }>('/institutes/regenerate-teacher-code', undefined, {});
}

export async function fetchChatMessages(channelId: string): Promise<ChatMessage[]> {
  return request<ChatMessage[]>(`/chat/messages?channelId=${encodeURIComponent(channelId)}`);
}

export async function postChatMessage(payload: {
  channelId: string;
  body: string;
  replyToId?: string | null;
}): Promise<ChatMessage> {
  return request<ChatMessage>('/chat/messages', undefined, payload);
}

export async function deleteChatMessage(messageId: string): Promise<{ ok: boolean }> {
  const response = await fetch(`/api/chat/messages/${encodeURIComponent(messageId)}`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(10000)
  });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) window.dispatchEvent(new Event('scholarly:unauthorized'));
  if (!response.ok) throw new RequestError((data as { error?: string }).error ?? 'Delete failed.', response.status);
  return data as { ok: boolean };
}
