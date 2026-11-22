import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname, basename } from 'node:path';
import { createApp } from './app.mjs';
import { attendanceSessionId, attendanceSlots } from '../src/academic-data.ts';

const origin='http://127.0.0.1:5173';
async function fixture(t,filename) {
  const app=createApp({filename,allowDemo:true});
  await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));
  const url='http://127.0.0.1:'+app.server.address().port;
  let closed=false;
  const close=async()=>{if(!closed){closed=true;await app.close();}};
  t.after(close);
  async function call(path,{token,body,method=body===undefined?'GET':'POST',headers={}}={}) {
    const response=await fetch(url+path,{method,headers:{Origin:origin,...(token?{Authorization:'Bearer '+token}:{}),...(body!==undefined?{'Content-Type':'application/json'}:{}),...headers},...(body!==undefined?{body:JSON.stringify(body)}:{})});
    return {status:response.status,data:await response.json()};
  }
  const session=async(role='Student',studentId='CS2401')=>{const result=await call('/api/demo/session',{body:{role,studentId}});assert.equal(result.status,201);return result.data.token;};
  const get=async token=>{const result=await call('/api/workspace',{token});assert.equal(result.status,200);return result.data;};
  const patch=(token,state,changes)=>call('/api/workspace',{token,method:'PATCH',body:{revision:state.revision,changes}});
  return {app,call,session,get,patch,close};
}
function personal(id='personal-test') {
  return {id,title:'Review AVL rotations',subject:'Data Structures',notes:'Practice two problems.',date:'2026-11-05',time:'18:00',origin:'Personal',status:'To do',priority:'Medium'};
}
function targeted(id='assignment-test') {
  return {id,title:'Targeted practice',subject:'Data Structures',notes:'Two traversal questions.',date:'2026-11-06',time:'17:00',audience:'Selected students',recipientIds:['CS2402'],remind:true,closed:false,total:999,submitted:999};
}
function attendanceRecord(state,{subject='Data Structures',subjectIndex=0,date='2026-02-16',slotIndex=0}={}) {
  return {id:attendanceSessionId(subjectIndex,date,slotIndex),subject,date,slot:attendanceSlots[slotIndex],records:Object.fromEntries(state.academics.students.map(student=>[student.id,true]))};
}
const studentSubject=(state,subject='Data Structures')=>state.academics.students[0].subjects.find(item=>item.subject===subject);

test('health, missing/invalid sessions, blocked origins, and invalid JSON',async t=>{
  const f=await fixture(t);
  assert.equal((await f.call('/api/health')).data.ok,true);
  assert.equal((await f.call('/api/workspace')).status,401);
  assert.equal((await f.call('/api/workspace',{token:'0'.repeat(64)})).status,401);
  assert.equal((await f.call('/api/demo/session',{body:{role:'Teacher'},headers:{Origin:'https://untrusted.example'}})).status,403);
  assert.equal((await f.call('/api/demo/session',{body:{role:'Admin'}})).status,400);
  const token=await f.session();
  const response=await fetch('http://127.0.0.1:'+f.app.server.address().port+'/api/workspace',{method:'PATCH',headers:{Origin:origin,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:'{bad'});
  assert.equal(response.status,400);
  assert.equal((await f.call('/api/demo/session',{body:{role:'Student',studentId:{invalid:true}}})).status,400);
});

test('personal CRUD persists across sessions and is private to the owning student',async t=>{
  const f=await fixture(t);const alex=await f.session();const emma=await f.session('Student','CS2402');
  let state=await f.get(alex);
  let result=await f.patch(alex,state,{deadlines:[...state.deadlines,personal()]});
  assert.equal(result.status,200);
  assert(!((await f.get(emma)).deadlines.some(item=>item.id==='personal-test')));
  const fresh=await f.session();state=await f.get(fresh);
  assert.equal(state.deadlines.find(item=>item.id==='personal-test').title,'Review AVL rotations');
  result=await f.patch(fresh,state,{deadlines:state.deadlines.map(item=>item.id==='personal-test'?{...item,title:'Updated study goal'}:item)});
  assert.equal(result.status,200);
  state=result.data;result=await f.patch(fresh,state,{deadlines:state.deadlines.filter(item=>item.id!=='personal-test')});
  assert.equal(result.status,200);assert(!result.data.deadlines.some(item=>item.id==='personal-test'));
});

test('students can update their own progress but cannot edit or remove shared assignment details',async t=>{
  const f=await fixture(t);const alex=await f.session();const emma=await f.session('Student','CS2402');
  let state=await f.get(alex);
  assert.equal((await f.patch(alex,state,{deadlines:state.deadlines.map(item=>item.id==='1'?{...item,title:'Tampered'}:item)})).status,403);
  assert.equal((await f.patch(alex,state,{deadlines:state.deadlines.filter(item=>item.id!=='1')})).status,403);
  const result=await f.patch(alex,state,{deadlines:state.deadlines.map(item=>item.id==='1'?{...item,status:'Completed'}:item)});
  assert.equal(result.status,200);
  assert.equal(result.data.deadlines.find(item=>item.id==='1').status,'Completed');
  assert.equal((await f.get(emma)).deadlines.find(item=>item.id==='1').status,'To do');
  assert.equal((await f.patch(alex,result.data,{assignments:[]})).status,403);
});

test('teacher publishing is atomic, recipient-filtered, and ignores forged submission counts',async t=>{
  const f=await fixture(t);const teacher=await f.session('Teacher');const alex=await f.session();const emma=await f.session('Student','CS2402');
  let state=await f.get(teacher);let result=await f.patch(teacher,state,{assignments:[...state.assignments,targeted()]});
  assert.equal(result.status,200);
  const stored=result.data.assignments.find(item=>item.id==='assignment-test');assert.equal(stored.total,1);assert.equal(stored.submitted,0);
  assert(!(await f.get(alex)).deadlines.some(item=>item.id==='assignment-test'));
  assert((await f.get(emma)).deadlines.some(item=>item.id==='assignment-test'));
  state=result.data;result=await f.patch(teacher,state,{assignments:state.assignments.map(item=>item.id==='assignment-test'?{...item,audience:'Entire class'}:item)});
  assert.equal(result.status,200);
  assert((await f.get(alex)).deadlines.some(item=>item.id==='assignment-test'));
  const student=await f.get(alex);assert.deepEqual(student.assignments,[]);assert.deepEqual(student.tasks,[]);assert.equal(student.draft,null);
});

test('bad recipients, impossible dates, duplicate IDs, collisions, and foreign teacher ownership are rejected',async t=>{
  const f=await fixture(t);const teacher=await f.session('Teacher');const state=await f.get(teacher);
  assert.equal((await f.patch(teacher,state,{assignments:[...state.assignments,{...targeted(),recipientIds:['NOT_IN_CLASS']}]})).status,400);
  assert.equal((await f.patch(teacher,state,{assignments:[...state.assignments,{...targeted(),date:'2026-02-30'}]})).status,400);
  assert.equal((await f.patch(teacher,state,{assignments:[...state.assignments,state.assignments[0]]})).status,400);
  assert.equal((await f.patch(teacher,state,{assignments:[...state.assignments,targeted('3')]})).status,409);
  assert.equal((await f.patch(teacher,state,{assignments:[...state.assignments,targeted('2')]})).status,403);
  assert.equal((await f.get(teacher)).revision,state.revision);
});

test('invalid multi-resource changes roll back all writes and do not advance revision',async t=>{
  const f=await fixture(t);const teacher=await f.session('Teacher');const state=await f.get(teacher);
  const result=await f.patch(teacher,state,{assignments:[...state.assignments,targeted()],tasks:[{id:'broken'}]});
  assert.equal(result.status,400);
  const after=await f.get(teacher);assert.equal(after.revision,state.revision);assert(!after.assignments.some(item=>item.id==='assignment-test'));
});

test('a stale revision returns 409 instead of overwriting another session',async t=>{
  const f=await fixture(t);const first=await f.session();const second=await f.session();const old=await f.get(second);
  const saved=await f.patch(first,old,{deadlines:[...old.deadlines,personal('first-change')]});assert.equal(saved.status,200);
  const stale=await f.patch(second,old,{deadlines:[...old.deadlines,personal('stale-change')]});assert.equal(stale.status,409);
  const after=await f.get(second);assert(after.deadlines.some(item=>item.id==='first-change'));assert(!after.deadlines.some(item=>item.id==='stale-change'));
});

test('teacher personal tasks and drafts are durable and private',async t=>{
  const f=await fixture(t);const teacher=await f.session('Teacher');const student=await f.session();const state=await f.get(teacher);
  const result=await f.patch(teacher,state,{tasks:[...state.tasks,{id:'teacher-private',title:'Prepare lesson',notes:'Private notes',category:'Lesson planning',date:'2026-11-06',time:'09:00',done:false}],draft:{...state.draft,title:'Draft persisted'}});
  assert.equal(result.status,200);
  const after=await f.get(await f.session('Teacher'));assert(after.tasks.some(item=>item.id==='teacher-private'));assert.equal(after.draft.title,'Draft persisted');
  assert(!(await f.get(student)).deadlines.some(item=>item.title==='Prepare lesson'));
});

test('file-backed data survives a database close and server restart',async t=>{
  const folder=await mkdtemp(join(tmpdir(),'scholarly-api-'));const filename=join(folder,'test.sqlite');
  // This test-created directory is the only recursive cleanup target.
  t.after(async()=>{assert.equal(dirname(folder),tmpdir());assert(basename(folder).startsWith('scholarly-api-'));await rm(folder,{recursive:true,force:true});});
  const first=await fixture(t,filename);const token=await first.session();const state=await first.get(token);
  assert.equal((await first.patch(token,state,{deadlines:[...state.deadlines,personal('survives-restart')]})).status,200);
  await first.close();
  const second=await fixture(t,filename);const after=await second.get(token);
  assert(after.deadlines.some(item=>item.id==='survives-restart'));
  await second.close();
});

test('academic reads contain only the student’s own published record and calculated baseline totals',async t=>{
  const f=await fixture(t);const student=await f.get(await f.session());const teacher=await f.get(await f.session('Teacher'));
  assert.equal(student.academics.students.length,1);assert.equal(student.academics.students[0].id,'CS2401');
  assert.deepEqual(student.assessments,[]);assert.deepEqual(student.attendanceSessions,[]);
  assert.deepEqual(studentSubject(student).scores,[35,38,41]);assert.equal(studentSubject(student).grade,'B+');
  assert.equal(student.academics.students[0].totalEarned,618);assert(Math.abs(student.academics.students[0].semesterAverage-82.4)<1e-9);
  assert.equal(student.academics.students[0].attended,160);assert.equal(student.academics.students[0].held,190);
  assert.equal(studentSubject(student,'Mathematics IV').recovery,4);
  assert.equal(teacher.academics.students.length,8);assert.deepEqual(teacher.academics.teachableSubjects,['Data Structures','Database Systems']);
});

test('attendance saves once per session and corrections change the numerator without double counting',async t=>{
  const f=await fixture(t);const teacher=await f.session('Teacher');const student=await f.session();let state=await f.get(teacher);
  const session=attendanceRecord(state);
  let result=await f.patch(teacher,state,{attendanceSessions:[session]});assert.equal(result.status,200);
  let row=studentSubject(await f.get(student));assert.equal(row.attended,37);assert.equal(row.held,41);
  state=result.data;result=await f.patch(teacher,state,{attendanceSessions:state.attendanceSessions});assert.equal(result.status,200);
  row=studentSubject(await f.get(student));assert.equal(row.attended,37);assert.equal(row.held,41);
  state=result.data;result=await f.patch(teacher,state,{attendanceSessions:[{...session,records:{...session.records,CS2401:false}}]});assert.equal(result.status,200);
  const after=await f.get(student);row=studentSubject(after);assert.equal(row.attended,36);assert.equal(row.held,41);
  assert.equal(after.academics.students[0].history[0].present,false);
  assert.equal(f.app.store.db.prepare('SELECT COUNT(*) n FROM attendance_sessions').get().n,1);
  assert.equal(f.app.store.db.prepare('SELECT COUNT(*) n FROM attendance_entries').get().n,8);
});

test('attendance is separated by subject, date, and session slot',async t=>{
  const f=await fixture(t);const teacher=await f.session('Teacher');const student=await f.session();const state=await f.get(teacher);
  const sessions=[attendanceRecord(state),attendanceRecord(state,{subject:'Database Systems',subjectIndex:1}),attendanceRecord(state,{date:'2026-02-17'}),attendanceRecord(state,{slotIndex:1})];
  const result=await f.patch(teacher,state,{attendanceSessions:sessions});assert.equal(result.status,200);
  const after=await f.get(student);assert.equal(studentSubject(after).held,43);assert.equal(studentSubject(after,'Database Systems').held,43);assert.equal(after.academics.students[0].history.length,4);
});

test('academic writes reject students, foreign subjects, missing roster members and invalid statuses',async t=>{
  const f=await fixture(t);const teacher=await f.session('Teacher');const student=await f.session();const state=await f.get(teacher);const session=attendanceRecord(state);
  assert.equal((await f.patch(student,state,{attendanceSessions:[session]})).status,403);
  assert.equal((await f.patch(teacher,state,{attendanceSessions:[attendanceRecord(state,{subject:'Mathematics IV',subjectIndex:2})]})).status,403);
  const missing={...session.records};delete missing.CS2408;
  assert.equal((await f.patch(teacher,state,{attendanceSessions:[{...session,records:missing}]})).status,400);
  assert.equal((await f.patch(teacher,state,{attendanceSessions:[{...session,records:{...session.records,CS2401:'present'}}]})).status,400);
  assert.equal((await f.patch(teacher,state,{attendanceSessions:[{...session,id:'wrong-session'}]})).status,400);
  assert.equal((await f.patch(teacher,state,{attendanceSessions:[attendanceRecord(state,{date:'2026-02-15'})]})).status,400);
  assert.equal((await f.get(teacher)).revision,state.revision);
});

test('unpublished scores stay teacher-only; publication, zero and blank values recalculate student totals',async t=>{
  const f=await fixture(t);const teacher=await f.session('Teacher');const student=await f.session();let state=await f.get(teacher);
  const change=(published,value)=>state.assessments.map(item=>item.id==='marks-0-1'?{...item,published,scores:{...item.scores,CS2401:value}}:item);
  let result=await f.patch(teacher,state,{assessments:change(false,47)});assert.equal(result.status,200);
  let after=await f.get(student);assert.equal(studentSubject(after).scores[1],null);assert.equal(studentSubject(after).total,76);assert.equal(studentSubject(after).maximum,100);
  assert.deepEqual(after.assessments,[]);
  state=result.data;result=await f.patch(teacher,state,{assessments:change(true,0)});assert.equal(result.status,200);
  after=await f.get(student);assert.equal(studentSubject(after).scores[1],0);assert.equal(studentSubject(after).maximum,150);assert.equal(studentSubject(after).grade,'C');
  state=result.data;result=await f.patch(teacher,state,{assessments:change(true,null)});assert.equal(result.status,200);
  after=await f.get(student);assert.equal(studentSubject(after).maximum,100);assert.equal(studentSubject(after).complete,false);assert.equal(after.academics.students[0].creditsEarned,16);
});

test('scores outside the assessment range and altered assessment identities are rejected',async t=>{
  const f=await fixture(t);const teacher=await f.session('Teacher');const student=await f.session();const state=await f.get(teacher);
  for(const invalid of [-1,51,'42'])assert.equal((await f.patch(teacher,state,{assessments:state.assessments.map((item,index)=>index===0?{...item,scores:{...item.scores,CS2401:invalid}}:item)})).status,400);
  assert.equal((await f.patch(teacher,state,{assessments:state.assessments.map((item,index)=>index===0?{...item,subject:'Mathematics IV'}:item)})).status,403);
  assert.equal((await f.patch(student,state,{assessments:state.assessments})).status,403);
  assert.equal((await f.get(teacher)).revision,state.revision);
});

test('invalid academic batch rolls back attendance and score writes together',async t=>{
  const f=await fixture(t);const teacher=await f.session('Teacher');const state=await f.get(teacher);
  const result=await f.patch(teacher,state,{attendanceSessions:[attendanceRecord(state)],assessments:state.assessments.map((item,index)=>index===0?{...item,scores:{...item.scores,CS2401:100}}:item)});
  assert.equal(result.status,400);const after=await f.get(teacher);assert.deepEqual(after.attendanceSessions,[]);assert.equal(after.revision,state.revision);
});

test('academic attendance and marks survive database restart',async t=>{
  const folder=await mkdtemp(join(tmpdir(),'scholarly-api-'));const filename=join(folder,'academic.sqlite');
  t.after(async()=>{assert.equal(dirname(folder),tmpdir());assert(basename(folder).startsWith('scholarly-api-'));await rm(folder,{recursive:true,force:true});});
  const first=await fixture(t,filename);const token=await first.session('Teacher');const state=await first.get(token);
  const result=await first.patch(token,state,{attendanceSessions:[attendanceRecord(state)],assessments:state.assessments.map(item=>item.id==='marks-0-1'?{...item,scores:{...item.scores,CS2401:49}}:item)});assert.equal(result.status,200);
  await first.close();const second=await fixture(t,filename);const after=await second.get(await second.session());assert.equal(studentSubject(after).held,41);assert.equal(studentSubject(after).scores[1],49);await second.close();
});
