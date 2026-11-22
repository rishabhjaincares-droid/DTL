import { useEffect, useState } from 'react';
import { dateLabel, downloadText, subjects } from './data';
import { assessmentKinds, attendanceSlots, attendanceSessionId, gradeFor, type AcademicStudent, type AttendanceSession, type Assessment } from './academic-data';
import type { AcademicResources } from './backend';
import { Badge, Heading, Metrics, Panel, Select } from './ui';

const pct=(n:number|null)=>n===null?'—':n.toFixed(1)+'%';
const sum=(numbers:number[])=>numbers.reduce((a,b)=>a+b,0);
const person=(student:AcademicStudent)=><div className="person"><span className="avatar">{student.initials}</span><div><strong>{student.name}</strong><small>{student.id} · CS 2A</small></div></div>;

export function AcademicChart({students}:{students:AcademicStudent[]}){
  return <div className="academic-chart" aria-label="Published assessment averages">{assessmentKinds.map((kind,index)=>{
    const scores=students.flatMap(student=>student.subjects.map(subject=>subject.scores[index])).filter((n):n is number=>n!==null);
    const average=scores.length?sum(scores)/scores.length/50*100:null;
    return <div className="academic-chart-column" key={kind}><strong>{pct(average)}</strong><div className="academic-chart-track"><i style={{height:(average??0)+'%'}}/></div><span>{kind}</span></div>;
  })}<p>Calculated from available published scores.</p></div>;
}

export function StudentMarks({student,exportReport}:{student:AcademicStudent;exportReport:()=>void}){
  const complete=student.subjects.filter(row=>row.complete);
  return <><Heading eyebrow="MARKS & PERFORMANCE" title="See how far you’ve come." subtitle="Published subject scores, grades and semester progress." action={<button onClick={exportReport}>↓ Download report</button>}/>
  <Metrics items={[
    {label:'Published average',value:pct(student.semesterAverage),note:student.totalEarned+' earned out of '+student.totalPossible+' published marks',icon:'ChartNoAxesCombined1',tone:'muted'},
    {label:'SGPA estimate',value:student.sgpa?.toFixed(1)??'—',note:'Based on '+complete.length+' fully assessed subjects',icon:'ChartNoAxesCombined1',tone:'muted'},
    {label:'Credits earned',value:student.creditsEarned+' / 20',note:'Fully assessed, passing subjects only',icon:'BookOpen',tone:'muted'},
    {label:'Subjects passed',value:student.passed+' / 5',note:'Complete published assessments only',icon:'CircleCheck',tone:'muted'},
  ]}/>
  <Panel title="Subject-wise performance" subtitle="Semester 4 · Computer Science · CS 2A" action={<Badge tone="green">Database records</Badge>}><div className="table-wrap"><table><thead><tr>{['SUBJECT','CREDITS','TEST 1 / 50','TEST 2 / 50','COURSE / 50','TOTAL','GRADE','CHANGE'].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>
    {student.subjects.map(row=><tr key={row.subject}><td><strong>{row.subject}</strong><small>{row.code} · {row.complete?'Complete':'Partial / unpublished'}</small></td><td>{row.credits}</td>{row.scores.map((value,i)=><td key={i}>{value??'—'}</td>)}<td><strong>{row.total} / {row.maximum}</strong></td><td><Badge tone={row.grade==='F'?'red':'green'}>{row.grade}</Badge></td><td>{row.change===null?'—':(row.change<0?'↓ ':'↑ ')+Math.abs(row.change).toFixed(1)+'%'}</td></tr>)}
    <tr className="total-row"><td colSpan={5}>Published semester total</td><td>{student.totalEarned} / {student.totalPossible}</td><td colSpan={2}>{pct(student.semesterAverage)}</td></tr>
  </tbody></table></div><p className="footnote">A dash means unpublished or not yet entered. Totals exclude those scores. SGPA is an estimate using the demo grade scale.</p></Panel>
  <div className="two-column"><Panel title="Assessment performance" subtitle="Your published averages across subjects"><AcademicChart students={[student]}/></Panel><Panel title="What your grades mean" subtitle="Calculated from current published scores">{['A+','A','B+','B','C','F'].map(grade=>{const count=student.subjects.filter(row=>row.grade===grade).length;return count?<div className="score-row" key={grade}><Badge tone={grade==='F'?'red':'green'}>{grade}</Badge><strong>{count} {count===1?'subject':'subjects'}</strong></div>:null;})}<p className="footnote">Demo grade scale: A+ ≥90 · A ≥80 · B+ ≥70 · B ≥60 · C ≥50. Grade points: 10, 9, 8, 7, 6; below 50 earns 0. Your institution’s official rules may differ.</p></Panel></div></>;
}

export function StudentAttendance({student,exportReport}:{student:AcademicStudent;exportReport:()=>void}){
  const [all,setAll]=useState(false);
  const risk=student.subjects.filter(row=>row.attendancePercent<75);
  const recovery=[...risk].sort((a,b)=>b.recovery-a.recovery)[0];
  return <><Heading eyebrow="ATTENDANCE" title="Show up for your future." subtitle="Historical totals plus attendance recorded by your teacher." action={<button onClick={exportReport}>↓ Download record</button>}/>
  <Metrics items={[
    {label:'Overall attendance',value:pct(student.attendancePercent),note:'Calculated from saved class records',icon:'CalendarCheck1',tone:'muted'},
    {label:'Classes attended',value:student.attended+' / '+student.held,note:'Across 5 subjects this semester',icon:'BookOpen',tone:'muted'},
    {label:'Subjects above 75%',value:(5-risk.length)+' / 5',note:risk.length?risk.length+' subjects need attention':'All subjects are on track',icon:'CircleCheck',tone:risk.length?'amber-text':'green-text'},
    {label:'Recovery goal',value:recovery?recovery.recovery+' classes':'On track',note:recovery?.subject??'Keep attending regularly',icon:'CalendarDays',tone:'muted'},
  ]}/>
  <Panel title="Subject-wise attendance" subtitle="Semester 4 · Minimum required: 75%" action={<Badge tone="green">Database records</Badge>}><div className="table-wrap"><table><thead><tr>{['SUBJECT','ATTENDED / HELD','ATTENDANCE','STATUS','RECOMMENDATION'].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{student.subjects.map(row=><tr key={row.subject}><td><strong>{row.subject}</strong></td><td>{row.attended} / {row.held}</td><td><strong className={row.attendancePercent<75?'red-text':''}>{pct(row.attendancePercent)}</strong><div className={'progress '+(row.attendancePercent<75?'red':'')}><i style={{width:row.attendancePercent+'%'}}/></div></td><td><Badge tone={row.attendancePercent<75?'red':'green'}>{row.attendancePercent<75?'At risk':'On track'}</Badge></td><td>{row.attendancePercent<75?'Attend the next '+row.recovery+' classes to reach 75%':'Can miss '+row.skippable+' classes while staying at 75%'}</td></tr>)}</tbody></table></div><p className="footnote">Estimates use current counts and a 75% requirement. Re-saving a subject/date/session updates its record without adding another class.</p></Panel>
  <div className="two-column"><Panel title="Recent attendance" subtitle="Sessions recorded after the historical baseline" action={<button className="text-button" onClick={()=>setAll(!all)}>{all?'Show recent':'View full history'} →</button>}>{student.history.length?<div className="attendance-history">{student.history.slice(0,all?100:7).map(item=><div key={item.date+item.subject+item.slot}><small>{dateLabel(item.date)}</small><span className={item.present?'green-text':'red-text'}>{item.present?'✓':'×'}</span><div><strong>{item.subject}</strong><small>{item.slot}</small></div></div>)}</div>:<p className="empty-state">Historical counts are loaded. New class records will appear here when a teacher saves attendance.</p>}</Panel>
  <Panel title="Your next best move" subtitle="CALCULATED ATTENDANCE PLAN"><div className={'callout '+(recovery?'amber':'green')}><strong>{recovery?'Let’s get '+recovery.subject+' back on track':'You’re on track in every subject'}</strong><p>{recovery?'Attend the next '+recovery.recovery+' classes to reach at least 75% ('+(recovery.attended+recovery.recovery)+' of '+(recovery.held+recovery.recovery)+' classes).':'Keep building a consistent attendance record.'}</p></div></Panel></div></>;
}

export function AttendanceTracker({resources,saving,notify,onDirtyChange}:{resources:AcademicResources;saving:boolean;notify:(message:string)=>void;onDirtyChange:(value:boolean)=>void}){
  const roster=resources.data.students;
  const [subject,setSubject]=useState(resources.data.teachableSubjects[0]);
  const [date,setDate]=useState('2026-02-16');
  const [slot,setSlot]=useState<string>(attendanceSlots[0]);
  const [query,setQuery]=useState('');
  const [drafts,setDrafts]=useState<Record<string,Record<string,boolean|null>>>({});
  const id=attendanceSessionId(subjects.indexOf(subject),date,attendanceSlots.indexOf(slot as typeof attendanceSlots[number]));
  const saved=resources.attendanceSessions.find(item=>item.id===id);
  const empty=Object.fromEntries(roster.map(student=>[student.id,null]));
  const record=drafts[id]??saved?.records??empty;
  const dirty=roster.some(student=>record[student.id] !== (saved?.records[student.id]??null));
  const anyDirty=Object.entries(drafts).some(([key,values])=>roster.some(student=>values[student.id] !== (resources.attendanceSessions.find(session=>session.id===key)?.records[student.id]??null)));
  useEffect(()=>{onDirtyChange(anyDirty);return()=>onDirtyChange(false);},[anyDirty,onDirtyChange]);
  const present=Object.values(record).filter(value=>value===true).length;
  const absent=Object.values(record).filter(value=>value===false).length;
  const pending=roster.length-present-absent;
  const setRecord=(value:Record<string,boolean|null>)=>setDrafts(current=>({...current,[id]:value}));
  const save=()=>{if(pending){notify('Mark every student before saving.');return;}const session:AttendanceSession={id,subject,date,slot:slot as AttendanceSession['slot'],records:record as Record<string,boolean>};resources.setAttendanceSessions(current=>current.some(item=>item.id===id)?current.map(item=>item.id===id?session:item):[...current,session]);notify('Attendance queued for the database. Student totals update after the save completes.');};
  const subjectRows=roster.map(student=>student.subjects.find(row=>row.subject===subject)!);
  const held=sum(subjectRows.map(row=>row.held));const attended=sum(subjectRows.map(row=>row.attended));
  return <><Heading eyebrow="ATTENDANCE TRACKER" title="Every student. Every class." subtitle="Record a class session and keep student attendance up to date." action={<button onClick={()=>downloadText('attendance-session.csv','Student,Student ID,Subject,Date,Session,Status\n'+roster.map(student=>[student.name,student.id,subject,date,slot,saved?.records[student.id]===true?'Present':saved?.records[student.id]===false?'Absent':'Not recorded'].join(',')).join('\n'))}>↓ Attendance reports</button>}/>
  <div className="filter-grid"><label>Class<input value={'CS 2A · '+roster.length+' demo students'} readOnly/></label><label>Subject<Select label="Attendance subject" value={subject} onChange={setSubject} options={resources.data.teachableSubjects}/></label><label>Date<input aria-label="Attendance date" type="date" min="2026-02-16" value={date} onChange={event=>setDate(event.target.value)}/></label><label>Session<Select label="Attendance session" value={slot} onChange={setSlot} options={[...attendanceSlots]}/></label></div>
  <div className="roster-layout"><Panel title="Class attendance roster" subtitle={roster.length+' students · '+date+' · '+subject} action={<button className="text-button" onClick={()=>setRecord(Object.fromEntries(roster.map(student=>[student.id,true])))}>Mark all present</button>}>
    <div className="toolbar"><input className="roster-search" aria-label="Search attendance roster" placeholder="Search by student or roll number" value={query} onChange={event=>setQuery(event.target.value)}/><Badge tone={dirty||pending?'amber':'green'}>{saving?'Saving…':dirty?'Draft · Unsaved changes':saved?'Saved in database':'Not recorded'}</Badge></div>
    <div className="table-wrap"><table><thead><tr><th>STUDENT</th><th>ROLL NO.</th><th>TO DATE</th><th>SESSION STATUS</th></tr></thead><tbody>{roster.filter(student=>(student.name+' '+student.id).toLowerCase().includes(query.toLowerCase())).map(student=>{const row=student.subjects.find(item=>item.subject===subject)!;return <tr key={student.id}><td>{person(student)}</td><td>{student.id}</td><td className={row.attendancePercent<75?'red-text':''}>{pct(row.attendancePercent)}</td><td><div className="segmented attendance-toggle">{[true,false].map(value=><button key={String(value)} className={record[student.id]===value?(value?'present':'absent'):''} aria-pressed={record[student.id]===value} aria-label={(value?'Present: ':'Absent: ')+student.name} onClick={()=>setRecord({...record,[student.id]:value})}>{value?'Present':'Absent'}</button>)}</div></td></tr>;})}</tbody></table></div>
    <div className="table-footer"><small>{pending} pending · Re-saving this session replaces its previous attendance.</small><div className="button-row">{dirty&&<button onClick={()=>setRecord(saved?.records??empty)}>Discard changes</button>}<button className="primary" disabled={saving||pending>0||!date||!dirty} onClick={save}>✓ Save attendance</button></div></div>
  </Panel><div className="stack"><Panel title="Session summary" subtitle={subject+' · '+date}><div className="attendance-summary"><strong>{pct(roster.length?present/roster.length*100:0)}</strong><p>of this roster marked present</p><div className="progress"><i style={{width:roster.length?present/roster.length*100+'%':'0%'}}/></div></div><div className="mini-metrics"><div className="green-text"><strong>{present}</strong><small>Present</small></div><div className="red-text"><strong>{absent}</strong><small>Absent</small></div><div><strong>{pending}</strong><small>Pending</small></div></div><p className="footnote">Saved subject attendance: {pct(held?attended/held*100:0)}. Student totals include historical counts plus saved sessions.</p></Panel><div className="callout red"><strong>{roster.filter(student=>student.subjects.find(row=>row.subject===subject)!.attendancePercent<75&&record[student.id]===false).length} students to follow up with</strong><p>Absent students below the 75% requirement may need support.</p></div><Panel title="A helpful habit"><p>Select the correct subject, date and session before saving. Students see updated totals after a reload or Refresh data.</p></Panel></div></div></>;
}

export function MarksEntry({resources,saving,notify,onDirtyChange}:{resources:AcademicResources;saving:boolean;notify:(message:string)=>void;onDirtyChange:(value:boolean)=>void}){
  const [subject,setSubject]=useState(resources.data.teachableSubjects[0]);
  const [kind,setKind]=useState<string>(assessmentKinds[1]);
  const [query,setQuery]=useState('');
  const [drafts,setDrafts]=useState<Record<string,Assessment>>({});
  const saved=resources.assessments.find(item=>item.subject===subject&&item.kind===kind)!;
  const draft=drafts[saved.id]??saved;
  const dirty=draft.published!==saved.published||resources.data.students.some(student=>draft.scores[student.id]!==saved.scores[student.id]);
  const anyDirty=Object.entries(drafts).some(([id,value])=>{const original=resources.assessments.find(item=>item.id===id);return original&&(value.published!==original.published||resources.data.students.some(student=>value.scores[student.id]!==original.scores[student.id]));});
  useEffect(()=>{onDirtyChange(anyDirty);return()=>onDirtyChange(false);},[anyDirty,onDirtyChange]);
  const graded=Object.values(draft.scores).filter((n):n is number=>n!==null);
  const change=(value:Partial<Assessment>)=>setDrafts(current=>({...current,[saved.id]:{...draft,...value}}));
  return <><Heading eyebrow="STUDENT MARKS ENTRY" title="Make every result count." subtitle="Save class scores and control which assessments students can see." action={<Badge>CS 2A · Semester 4</Badge>}/>
  <div className="filter-grid"><label>Class<input readOnly value={'CS 2A · '+resources.data.students.length+' students'}/></label><label>Subject<Select label="Marks subject" value={subject} onChange={setSubject} options={resources.data.teachableSubjects}/></label><label>Assessment<Select label="Marks assessment" value={kind} onChange={setKind} options={[...assessmentKinds]}/></label><label>Maximum marks<input readOnly value="50"/></label></div>
  <div className="roster-layout"><Panel title="Student scores" subtitle={subject+' · '+kind} action={<Badge tone={dirty?'amber':'green'}>{saving?'Saving…':dirty?'Unsaved changes':'Saved in database'}</Badge>}>
    <form onSubmit={event=>{event.preventDefault();resources.setAssessments(current=>current.map(item=>item.id===draft.id?draft:item));notify('Assessment changes queued. Published student totals update after the save completes.');}}>
      <input className="roster-search" aria-label="Search marks roster" placeholder="Search by name or roll number" value={query} onChange={event=>setQuery(event.target.value)}/>
      <div className="table-wrap"><table><thead><tr><th>STUDENT</th><th>ROLL NO.</th><th>EARNED / 50</th><th>PERCENTAGE</th><th>GRADE</th></tr></thead><tbody>{resources.data.students.filter(student=>(student.name+' '+student.id).toLowerCase().includes(query.toLowerCase())).map(student=>{const value=draft.scores[student.id];const percentage=value===null?null:value/50*100;return <tr key={student.id}><td>{person(student)}</td><td>{student.id}</td><td><input type="number" className="score-input" min={0} max={50} step="any" aria-label={'Score for '+student.name} value={value??''} onChange={event=>change({scores:{...draft.scores,[student.id]:event.target.value===''?null:Number(event.target.value)}})}/></td><td>{pct(percentage)}</td><td><Badge tone={percentage!==null&&percentage<50?'red':'green'}>{gradeFor(percentage)}</Badge></td></tr>;})}</tbody></table></div>
      <label className="publication-choice"><input type="checkbox" checked={draft.published} onChange={event=>change({published:event.target.checked})}/><span>Visible to students<small>Only published scores appear in student marks. Turning this off removes this assessment from their totals.</small></span></label>
      <div className="button-row">{dirty&&<button type="button" onClick={()=>setDrafts(current=>({...current,[saved.id]:saved}))}>Discard changes</button>}<button className="primary" disabled={saving||!dirty}>Save scores</button></div>
    </form>
  </Panel><div className="stack"><Panel title="Assessment summary" subtitle="Based on the scores in this editor"><div className="mini-metrics"><div><strong>{graded.length}</strong><small>Scores entered</small></div><div><strong>{resources.data.students.length-graded.length}</strong><small>Not graded</small></div></div><div className="attendance-summary"><strong>{pct(graded.length?sum(graded)/graded.length/50*100:null)}</strong><p>Class assessment average</p></div><p className="footnote">Blank scores mean not yet graded. Zero is a valid earned score. Values must be between 0 and 50.</p></Panel><Panel title="Publishing scores"><p>Save publishes the current values when Visible to students is enabled. Otherwise the scores remain teacher-only.</p><p>Institution-specific grade policies are not configured.</p></Panel></div></div></>;
}

export function ClassOverview({resources,exportReport}:{resources:AcademicResources;exportReport:()=>void}){
  const [query,setQuery]=useState('');const [filter,setFilter]=useState('All students');const [sort,setSort]=useState('Roll number');
  const students=resources.data.students;
  const earned=sum(students.map(student=>student.totalEarned));const possible=sum(students.map(student=>student.totalPossible));
  const attended=sum(students.map(student=>student.attended));const held=sum(students.map(student=>student.held));
  const atRisk=students.filter(student=>student.subjects.some(row=>row.attendancePercent<75));
  let rows=students.filter(student=>(student.name+' '+student.id).toLowerCase().includes(query.toLowerCase())&&(filter!=='Needs support'||student.subjects.some(row=>row.attendancePercent<75)));
  if(sort==='Average')rows=[...rows].sort((a,b)=>(b.semesterAverage??-1)-(a.semesterAverage??-1));
  return <><Heading eyebrow="CLASS OVERVIEW" title="A clearer picture of your class." subtitle="Calculated academic progress and attendance for the enrolled demo roster." action={<button onClick={exportReport}>↓ Export report</button>}/>
  <Metrics items={[
    {label:'Class average',value:pct(possible?earned/possible*100:null),note:'Available published scores',icon:'ChartNoAxesCombined1',tone:'muted'},
    {label:'Overall attendance',value:pct(held?attended/held*100:0),note:'Historical totals plus saved sessions',icon:'CalendarCheck1',tone:'muted'},
    {label:'Scoring above 75%',value:students.filter(student=>(student.semesterAverage??0)>=75).length+' / '+students.length,note:'Current published average',icon:'CircleCheck',tone:'muted'},
    {label:'Attendance alerts',value:String(atRisk.length).padStart(2,'0'),note:'Below 75% in at least 1 subject',icon:'Clock3',tone:'amber-text'},
  ]}/>
  <div className="two-column"><Panel title="Academic performance" subtitle="Published assessment averages"><AcademicChart students={students}/></Panel><Panel title="Subject averages" subtitle="Available published scores">{subjects.map(subject=>{const records=students.flatMap(student=>student.subjects.filter(row=>row.subject===subject));const outOf=sum(records.map(row=>row.maximum));const average=outOf?sum(records.map(row=>row.total))/outOf*100:null;return <div className="subject-average" key={subject}><span>{subject}</span><div className="progress"><i style={{width:(average??0)+'%'}}/></div><strong>{pct(average)}</strong></div>;})}</Panel></div>
  <Panel title="Student roster" subtitle={students.length+' enrolled demo students · Computer Science · Section A'} action={<button className="text-button" onClick={()=>setFilter('Needs support')}>View attendance alerts →</button>}>
    <div className="toolbar"><input aria-label="Search class roster" className="roster-search" placeholder="Search by name or roll number" value={query} onChange={event=>setQuery(event.target.value)}/><div className="filters"><Select value={filter} onChange={setFilter} options={['All students','Needs support']} label="Student status"/><Select value={sort} onChange={setSort} options={['Roll number','Average']} label="Sort students"/></div></div>
    <div className="table-wrap"><table><thead><tr>{['STUDENT','ROLL NO.','AVERAGE','ATTENDANCE','STATUS'].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{rows.map(student=>{const risk=student.subjects.some(row=>row.attendancePercent<75);return <tr key={student.id}><td>{person(student)}</td><td>{student.id}</td><td>{pct(student.semesterAverage)}</td><td>{pct(student.attendancePercent)}</td><td><Badge tone={risk?'amber':'green'}>{risk?'Attendance attention':'On track'}</Badge></td></tr>;})}</tbody></table></div>{!rows.length&&<p className="empty-state">No students match your search.</p>}<p className="footnote">Counts and averages come from the database’s eight enrolled demo identities.</p>
  </Panel></>;
}
