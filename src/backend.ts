import { useCallback, useEffect, useRef, useState } from 'react';
import type { Deadline } from './data';
import type { Assignment, AssignmentDraft, PersonalTask } from './teacher-data';

export type Workspace = {
  revision:number;
  user:{id:string;role:'Student'|'Teacher';name:string};
  deadlines:Deadline[];
  assignments:Assignment[];
  tasks:PersonalTask[];
  draft:AssignmentDraft|null;
};
type Resource = 'deadlines'|'assignments'|'tasks'|'draft';
type Changes = Partial<Pick<Workspace,Resource>>;
export type ResourceSetter<T> = (value:T|((current:T)=>T))=>void;
export type TeacherResources = {
  tasks:PersonalTask[];setTasks:ResourceSetter<PersonalTask[]>;
  assignments:Assignment[];setAssignments:ResourceSetter<Assignment[]>;
  draft:AssignmentDraft;setDraft:ResourceSetter<AssignmentDraft>;
};
class RequestError extends Error {constructor(message:string,readonly status=0){super(message);}}
async function request<T>(path:string,token?:string,body?:unknown,signal?:AbortSignal):Promise<T>{
  let response:Response;
  try {response=await fetch('/api'+path,{method:body===undefined?'GET':path==='/workspace'?'PATCH':'POST',headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)}),signal});}
  catch(error){if(signal?.aborted)throw error;throw new RequestError('Cannot reach the backend. Start it with npm run dev:api, then retry.');}
  let data:unknown;
  try{data=await response.json();}catch{throw new RequestError('The backend returned an unexpected response.',response.status);}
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
  const token=useRef('');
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
    base.current=null;view.current=null;token.current='';
    setWorkspace(null);setLoading(true);setSaving(false);setError('');setConflict(false);
    void (async()=>{
      try{
        const session=await request<{token:string}>('/demo/session',undefined,{role},controller.signal);
        const data=await request<Workspace>('/workspace',session.token,undefined,controller.signal);
        if(generation.current!==epoch||controller.signal.aborted)return;
        token.current=session.token;base.current=data;view.current=data;setWorkspace(data);
      }catch(problem){if(!controller.signal.aborted)setError(problem instanceof Error?problem.message:'Could not load the workspace.');}
      finally{if(!controller.signal.aborted)setLoading(false);}
    })();
    return()=>{controller.abort();clearTimeout(timer.current);};
  },[role,reloadKey]);

  const flush=useCallback(async()=>{
    if(busy.current||failed.current||!base.current||!token.current||!Object.keys(pending.current).length)return;
    const epoch=generation.current;
    const changes=pending.current;pending.current={};busy.current=true;setSaving(true);
    try{
      const result=await request<Workspace>('/workspace',token.current,{revision:base.current.revision,changes});
      if(generation.current!==epoch)return;
      base.current=result;view.current={...result,...pending.current};setWorkspace(view.current);
      setError('');setConflict(false);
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
    teacher:ready&&workspace?.draft?{
      tasks:workspace.tasks,setTasks:(value:PersonalTask[]|((current:PersonalTask[])=>PersonalTask[]))=>setResource('tasks',value),
      assignments:workspace.assignments,setAssignments:(value:Assignment[]|((current:Assignment[])=>Assignment[]))=>setResource('assignments',value),
      draft:workspace.draft,setDraft:(value:AssignmentDraft|((current:AssignmentDraft)=>AssignmentDraft))=>setResource('draft',value as AssignmentDraft|((current:AssignmentDraft|null)=>AssignmentDraft)),
    } satisfies TeacherResources:null,
  };
}
