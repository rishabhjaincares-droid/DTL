import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { initialDeadlines, students } from '../src/data.ts';
import { defaultDraft, initialAssignments, initialTasks } from '../src/teacher-data.ts';
import { assignment, deadline, list, requireThat, task } from './validation.mjs';
import { createAcademics } from './academics.mjs';
import { createPlanner } from './planner.mjs';
import { createCourses } from './courses.mjs';
import { createMaterials } from './materials.mjs';

export function openDatabase(filename, options = {}) {
  if (filename !== ':memory:') mkdirSync(dirname(filename), {recursive:true});
  const db = new DatabaseSync(filename);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY,value INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,role TEXT NOT NULL,name TEXT NOT NULL,class_id TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS assignments(id TEXT PRIMARY KEY,owner_id TEXT NOT NULL REFERENCES users(id),class_id TEXT NOT NULL,data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS recipients(assignment_id TEXT REFERENCES assignments(id) ON DELETE CASCADE,student_id TEXT REFERENCES users(id),PRIMARY KEY(assignment_id,student_id));
    CREATE TABLE IF NOT EXISTS resources(owner_id TEXT NOT NULL REFERENCES users(id),kind TEXT NOT NULL,data TEXT NOT NULL,PRIMARY KEY(owner_id,kind));
    CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),expires INTEGER NOT NULL);
    INSERT OR IGNORE INTO meta VALUES('revision',0);
  `);
  const setResource = (owner,kind,value) => db.prepare('INSERT INTO resources VALUES(?,?,?) ON CONFLICT(owner_id,kind) DO UPDATE SET data=excluded.data').run(owner,kind,JSON.stringify(value));
  const getResource = (owner,kind,fallback) => {const row=db.prepare('SELECT data FROM resources WHERE owner_id=? AND kind=?').get(owner,kind);return row?JSON.parse(row.data):fallback;};
  function transaction(fn) {
    if (transaction._depth > 0) return fn();
    transaction._depth = (transaction._depth || 0) + 1;
    db.exec('BEGIN IMMEDIATE');
    try { const result = fn(); db.exec('COMMIT'); transaction._depth--; return result; }
    catch (error) { db.exec('ROLLBACK'); transaction._depth--; throw error; }
  }
  transaction._depth = 0;
  const revision = () => Number(db.prepare("SELECT value FROM meta WHERE key='revision'").get().value);
  const members = () => db.prepare("SELECT id FROM users WHERE role='Student' AND class_id='CS2A'").all().map(row=>row.id);
  function storeAssignment(owner,item) {
    const classId = item.className || 'CS 2A';
    db.prepare('INSERT INTO assignments VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data').run(item.id,owner,classId,JSON.stringify(item));
    db.prepare('DELETE FROM recipients WHERE assignment_id=?').run(item.id);
    for(const student of item.recipientIds) db.prepare('INSERT INTO recipients VALUES(?,?)').run(item.id,student);
  }
  if (!db.prepare("SELECT value FROM meta WHERE key='seeded'").get()) transaction(()=>{
    for(const [index,student] of students.entries()) db.prepare('INSERT INTO users VALUES(?,?,?,?)').run('CS240'+(index+1),'Student',student.name,'CS2A');
    for(const [id,name] of [['MC','Dr. Maya Chen'],['DL','Prof. Daniel Lee'],['SP','Prof. Sarah Patel'],['JW','Prof. James Wilson']]) db.prepare('INSERT INTO users VALUES(?,?,?,?)').run(id,'Teacher',name,'CS2A');
    for(const item of initialAssignments) storeAssignment('MC',item);
    for(const [id,owner] of [['2','DL'],['5','SP'],['6','JW']]) {
      const item=initialDeadlines.find(value=>value.id===id);
      storeAssignment(owner,{...defaultDraft,id,title:item.title,notes:item.notes,subject:item.subject,date:item.date,time:item.time,closed:false,submitted:0,total:42});
    }
    setResource('CS2401','personal',initialDeadlines.filter(item=>item.origin==='Personal'));
    setResource('CS2401','progress',Object.fromEntries(initialDeadlines.filter(item=>item.origin==='Teacher assigned').map(item=>[item.id,item.status])));
    setResource('MC','tasks',initialTasks); setResource('MC','draft',defaultDraft);
    db.prepare("INSERT INTO meta VALUES('seeded',1)").run();
  });

  const academics=createAcademics(db,transaction);
  const planner=createPlanner(db,transaction,options.plannerOptions);
  const courses=createCourses(db,transaction);
  const materials=createMaterials(db,transaction);

  function snapshot(user) {
    const progress=getResource(user.id,'progress',{});
    const rows=user.role==='Teacher'
      ?db.prepare('SELECT a.*,u.name FROM assignments a JOIN users u ON u.id=a.owner_id WHERE a.owner_id=?').all(user.id)
      :db.prepare(`SELECT DISTINCT a.*,u.name FROM assignments a JOIN users u ON u.id=a.owner_id
        WHERE (a.class_id=? OR a.class_id IN (
          SELECT c.class_name FROM course_enrollments e JOIN courses c ON c.id=e.course_id WHERE e.student_id=? AND e.status='approved'
        )) AND (json_extract(a.data,'$.audience')='Entire class' OR EXISTS(SELECT 1 FROM recipients r WHERE r.assignment_id=a.id AND r.student_id=?))`).all(user.class_id,user.id,user.id);
    const shared=rows.map(row=>{
      const item=JSON.parse(row.data);const seeded=initialDeadlines.find(value=>value.id===item.id);
      return {id:item.id,title:item.title,subject:item.subject,notes:item.notes,date:item.date,time:item.time,
        origin:'Teacher assigned',status:progress[item.id]??(item.closed?'Completed':'To do'),priority:seeded?.priority??'Medium',assignedBy:row.name,className:item.className || row.class_id || 'CS 2A',
        ...(item.audience==='Selected students'?{recipientIds:user.role==='Student'?[user.id]:item.recipientIds}:{}),
      };
    });
    const deadlines=user.role==='Student'?[...shared,...getResource(user.id,'personal',[])]:shared;
    const referenceOrder=new Map(initialDeadlines.map((item,index)=>[item.id,index]));
    deadlines.sort((a,b)=>(referenceOrder.get(a.id)??initialDeadlines.length)-(referenceOrder.get(b.id)??initialDeadlines.length));
    const teacherClasses = user.role === 'Teacher' ? Array.from(new Set([
      user.class_id,
      ...db.prepare('SELECT DISTINCT class_name FROM courses WHERE teacher_id = ?').all(user.id).map(r => r.class_name),
      ...db.prepare('SELECT DISTINCT class_id FROM assignments WHERE owner_id = ?').all(user.id).map(r => r.class_id)
    ])).filter(Boolean) : [user.class_id];
    return {user:{id:user.id,role:user.role,name:user.name},revision:revision(),deadlines,
      assignments:user.role==='Teacher'?rows.map(row=>JSON.parse(row.data)):[],
      tasks:user.role==='Teacher'?getResource(user.id,'tasks',[]):[],
      draft:user.role==='Teacher'?getResource(user.id,'draft',defaultDraft):null,
      courses:courses.getCourses(user),
      classes:teacherClasses,
      academics:academics.project(user),attendanceSessions:academics.attendanceSessions(user),assessments:academics.assessments(user)};
  }

  function update(user,body) {return transaction(()=>{
    requireThat(Number.isSafeInteger(body?.revision), 'A workspace revision is required.');
    requireThat(body.revision===revision(), 'This workspace changed in another session. Reload before retrying.',409);
    requireThat(body.changes && typeof body.changes==='object' && !Array.isArray(body.changes), 'Expected workspace changes.');
    const keys=Object.keys(body.changes);
    const allowed=user.role==='Teacher'?['assignments','tasks','draft','attendanceSessions','assessments']:['deadlines'];
    requireThat(keys.length>0 && keys.every(key=>allowed.includes(key)), 'This role cannot change the requested resource.',403);
    if('deadlines' in body.changes) {
      const next=list(body.changes.deadlines,'deadlines').map(deadline);
      const current=snapshot(user).deadlines;
      const shared=current.filter(item=>item.origin==='Teacher assigned');
      for(const item of shared) {
        const incoming=next.find(value=>value.id===item.id);
        requireThat(incoming && isDeepStrictEqual({...incoming,status:item.status},item), 'Shared assignment details are read-only for students.',403);
      }
      for(const item of next) {
        if(item.origin==='Teacher assigned') requireThat(shared.some(value=>value.id===item.id), 'Assignment is not available to this student.',403);
        else {
          requireThat(!db.prepare('SELECT id FROM assignments WHERE id=?').get(item.id), 'Record ID is already in use.',409);
          requireThat(!item.recipientIds && !item.assignedBy && !item.className, 'Personal deadlines cannot assign other students.');
        }
      }
      setResource(user.id,'personal',next.filter(item=>item.origin==='Personal'));
      setResource(user.id,'progress',{...getResource(user.id,'progress',{}),...Object.fromEntries(next.filter(item=>item.origin==='Teacher assigned').map(item=>[item.id,item.status]))});
    }
    if('assignments' in body.changes) {
      const incoming=list(body.changes.assignments,'assignments');
      const current=db.prepare('SELECT id,data FROM assignments WHERE owner_id=?').all(user.id);
      // Closing an assignment preserves records; the initial API does not offer bulk deletion.
      requireThat(current.every(item=>incoming.some(value=>value.id===item.id)), 'Close assignments instead of removing them.');
      for(const value of incoming) {
        const normalized=assignment(value,members());
        const existing=db.prepare('SELECT owner_id,data FROM assignments WHERE id=?').get(value.id);
        requireThat(!existing || existing.owner_id===user.id, 'This assignment belongs to another teacher.',403);
        if(!existing) requireThat(!db.prepare("SELECT data FROM resources WHERE kind='personal'").all().some(row=>JSON.parse(row.data).some(item=>item.id===value.id)), 'Record ID is already in use.',409);
        const previous=existing?JSON.parse(existing.data):null;
        normalized.submitted=previous?.submitted??0;
        normalized.total=normalized.audience==='Entire class'?42:normalized.recipientIds.length;
        storeAssignment(user.id,normalized);
      }
    }
    if('tasks' in body.changes) setResource(user.id,'tasks',list(body.changes.tasks,'personal tasks').map(task));
    if('draft' in body.changes) setResource(user.id,'draft',assignment(body.changes.draft,members(),true));
    academics.apply(user,body.changes);
    db.prepare("UPDATE meta SET value=value+1 WHERE key='revision'").run();
    return snapshot(user);
  });}
  return {db,snapshot,update,revision,planner,courses,materials,close:()=>db.close()};
}
