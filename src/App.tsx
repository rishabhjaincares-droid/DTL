import { useEffect, useRef, useState } from 'react';
import { useBackendWorkspace } from './backend';
import { downloadText, initialDeadlines, initialPapers, subjects } from './data';
import { gradeFor, type AcademicSnapshot, type Assessment } from './academic-data';
import { Badge, Heading, Icon, Metrics, Panel, useStored } from './ui';
import { Deadlines } from './Deadlines';
import { TeacherDeadlines } from './TeacherDeadlines';
import { PaperLibrary, PaperReview, PaperUpload } from './Papers';
import { AcademicChart, AttendanceTracker, ClassOverview, MarksEntry, StudentAttendance, StudentMarks } from './Records';
import { AuthGate, type Account } from './Auth';

type Role='Student'|'Teacher';
const studentNav=['Dashboard','Deadlines','Question Papers','Marks','Attendance','Profile'];
const teacherNav=['Dashboard','Deadlines Manager','Question Paper Uploads','Student Marks Entry','Attendance Tracker','Class Overview'];
const navIcons=['LayoutDashboard','CalendarClock','Files','ChartNoAxesCombined','CalendarCheck','UserRound'];
const teacherIcons=['LayoutDashboard','CalendarClock','CloudUpload','NotebookPen','CalendarCheck','UsersRound'];
export default function App(){
  return <AuthGate>{(user,logout)=><WorkspaceApp key={user.id} user={user} logout={logout}/>}</AuthGate>;
}
function WorkspaceApp({user,logout}:{user:Account;logout:()=>Promise<void>}){
  const initialRoute=()=>{const [requestedRole,page]=location.hash.slice(1).split('/');let decoded='Dashboard';try{decoded=decodeURIComponent(page||'Dashboard');}catch{/* Invalid routes return to the dashboard. */}return {role:user.role,page:requestedRole===user.role?decoded:'Dashboard'};};
  const [route,setRoute]=useState(initialRoute);
  useEffect(()=>{history.replaceState(null,'','#'+route.role+'/'+encodeURIComponent(route.page));},[route]);
  const [academicDraftDirty,setAcademicDraftDirty]=useState(false);
  useEffect(()=>{const warn=(event:BeforeUnloadEvent)=>{if(academicDraftDirty)event.preventDefault();};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[academicDraftDirty]);
  const {role,page}=route;
  const backend=useBackendWorkspace(role);
  const deadlines=backend.workspace?.user.role===role?backend.workspace.deadlines:[];
  const setDeadlines=backend.setDeadlines;
  const studentDeadlines=deadlines;
  const setStudentDeadlines=(next:typeof initialDeadlines)=>setDeadlines(next);
  const initials=user.name.split(' ').map(value=>value[0]).slice(0,2).join('');
  const [signingOut,setSigningOut]=useState(false);
  async function signOut(){if(academicDraftDirty&&!window.confirm('Sign out without saving your attendance or mark changes?'))return;setSigningOut(true);try{await logout();}catch{notify('Could not sign out. Check your connection and try again.');}finally{setSigningOut(false);}}
  const screenIconSource=role==='Teacher'&&page==='Deadlines Manager'?'4-61156':role==='Student'&&page==='Deadlines'?'4-59423':role==='Student'&&page==='Question Papers'?'4-59678':role==='Teacher'?'4-60933':'student';
  const [papers,setPapers]=useStored('papers',initialPapers);
  const [toast,setToast]=useState('');
  const [query,setQuery]=useState('');
  const [searchOpen,setSearchOpen]=useState(false);
  const [menuOpen,setMenuOpen]=useState(false);
  const [notice,setNotice]=useState(false);
  const [reviewId,setReviewId]=useState<string|null>(null);
  const searchRef=useRef<HTMLInputElement>(null);
  const nav=role==='Student'?studentNav:teacherNav;
  const notify=(message:string)=>setToast(message);
  function navigate(next:string,nextRole:Role=role){if(nextRole!==user.role)return;if(academicDraftDirty&&next!==page&&!window.confirm('Leave without saving your attendance or mark changes?'))return;location.hash=user.role+'/'+encodeURIComponent(next);setRoute({role:user.role,page:next});setReviewId(null);setMenuOpen(false);setQuery('');setSearchOpen(false);window.scrollTo(0,0);}
  useEffect(()=>{const onHash=()=>{setRoute(initialRoute());setReviewId(null);};window.addEventListener('hashchange',onHash);return()=>window.removeEventListener('hashchange',onHash);},[]);
  useEffect(()=>{document.title=page+' | scholarly.';},[page]);
  useEffect(()=>{if(!toast)return;const timer=setTimeout(()=>setToast(''),4500);return()=>clearTimeout(timer);},[toast]);
  useEffect(()=>{const key=(e:KeyboardEvent)=>{if((e.ctrlKey||e.metaKey)&&e.key==='k'){e.preventDefault();searchRef.current?.focus();}if(e.key==='Escape'){setSearchOpen(false);setNotice(false);setMenuOpen(false);}};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);},[]);
  const exportReport=(kind:'marks'|'attendance'='marks')=>{
    const rows:(string|number|null)[][]=[kind==='marks'?['Student','Student ID','Subject','Test 1','Test 2','Course','Published total','Published maximum','Grade']:['Student','Student ID','Subject','Attended','Held','Attendance percentage']];
    for(const student of backend.workspace?.academics.students??[])for(const row of student.subjects)rows.push(kind==='marks'?[student.name,student.id,row.subject,...row.scores,row.total,row.maximum,row.grade]:[student.name,student.id,row.subject,row.attended,row.held,row.attendancePercent.toFixed(1)]);
    downloadText('scholarly-'+kind+'.csv',rows.map(row=>row.map(value=>'"'+String(value??'').replaceAll('"','""')+'"').join(',')).join('\n'));
    notify('Your database report has been downloaded.');
  };
  const results=[...nav.map(title=>({title,page:title})),...(role==='Student'?studentDeadlines:deadlines).map(d=>({title:d.title,page:role==='Student'?'Deadlines':'Dashboard'})),...subjects.map(title=>({title,page:role==='Student'?'Marks':'Class Overview'}))].filter(x=>x.title.toLowerCase().includes(query.toLowerCase())).slice(0,7);
  return <><a className="skip-link" href="#content" onClick={e=>{e.preventDefault();document.getElementById('content')?.focus();}}>Skip to content</a><div className="app-shell">
    <aside className={'sidebar '+(menuOpen?'open':'')}><a href="#Student/Dashboard" className="brand" onClick={e=>{e.preventDefault();navigate('Dashboard');}}><span className="brand-mark"><Icon name="GraduationCap"/></span><span>scholarly.</span></a>
      <div className="workspace"><p className="sidebar-label">YOUR WORKSPACE</p><div className="workspace-identity"><strong>{role}</strong><span>· Signed in</span></div></div>
      <nav aria-label="Main navigation">{nav.map((item,i)=><a key={item} href={'#'+role+'/'+encodeURIComponent(item)} className={'nav-link '+(page===item?'active':'')} aria-current={page===item?'page':undefined} onClick={e=>{e.preventDefault();navigate(item);}}><Icon name={(role==='Student'?navIcons:teacherIcons)[i]} source={screenIconSource}/><span>{item}</span>{item==='Deadlines'&&<small>{studentDeadlines.filter(x=>x.status!=='Completed').length}</small>}</a>)}</nav>
      <div className="semester"><strong><Icon name="BookOpen"/> Semester 4</strong><p>Computer Science · 2025–26</p><div className="progress"><i style={{width:'68%'}}/></div><small>Week 12 of 18</small></div>
      <div className="account-controls"><button className="help-button" onClick={()=>navigate('Help & resources')}><Icon name="CircleHelp"/> Help & resources</button><button className="account" onClick={()=>navigate(role==='Student'?'Profile':'Class Overview')}><span className="avatar">{initials}</span><span><strong>{user.name}</strong><small>{role==='Student'?user.id:'Teacher account'}</small></span><Icon name="ChevronsUpDown"/></button><button className="account-signout" disabled={backend.saving||signingOut} onClick={()=>void signOut()}>{signingOut?'Signing out…':'Sign out'}</button></div>
    </aside>
    {menuOpen&&<button className="sidebar-scrim" aria-label="Close navigation" onClick={()=>setMenuOpen(false)}/>}
    <div className="main-workspace"><header className="topbar"><button className="mobile-menu" aria-label="Open navigation" onClick={()=>setMenuOpen(true)}>☰</button><div className="breadcrumb"><span>{role} workspace</span><Icon name="ChevronRight"/><strong>{reviewId?'Question Papers':page}</strong></div><div className="utilities"><div className="global-search"><Icon name="Search"/><input ref={searchRef} aria-label="Search anything" placeholder="Search anything..." value={query} onFocus={()=>setSearchOpen(true)} onChange={e=>setQuery(e.target.value)}/><kbd>⌘ K</kbd>{searchOpen&&<><button className="search-dismiss" tabIndex={-1} aria-label="Close search" onClick={()=>setSearchOpen(false)}/><div className="search-results">{results.length?results.map((r,i)=><button key={i} onClick={()=>navigate(r.page)}>{r.title}<span>→</span></button>):<p>No matching pages or deadlines.</p>}</div></>}</div><span className="top-date" title="Reference date for the sample semester">Mon, 16 Feb 2026</span><button className="icon-button" aria-label="Notifications" onClick={()=>setNotice(!notice)}><Icon name="Bell"/></button><span className="avatar small">{initials}</span></div>{notice&&<div className="notification-panel"><h2>Your updates</h2><p>Database normalization report is due tomorrow.</p><p>Data Structures · Unit Test 2 is available for review.</p><button className="text-button" onClick={()=>{navigate('Deadlines','Student');setNotice(false);}}>View deadlines →</button></div>}</header>
    <main className="page-content" id="content" tabIndex={-1}>
      <div className={'backend-status '+(backend.error?'backend-error':'')} role={backend.error?'alert':'status'}><span>{backend.error?backend.error:backend.loading?'Connecting to your workspace…':backend.saving?'Saving changes…':'Workspace saved to the database · Authenticated'}</span><div className="button-row">{backend.error&&backend.ready&&!backend.conflict&&<button onClick={backend.retry}>Retry saving</button>}{!backend.saving&&<button onClick={backend.reload}>{backend.error?'Reload server data':'Refresh data'}</button>}</div>{backend.conflict&&<small>Reload to get the latest records before editing again. A recovery copy of unsaved edits is kept in this browser.</small>}</div>
      {!backend.ready?<Panel title={backend.loading?'Loading workspace…':'Backend unavailable'}><p>{backend.loading?'Loading your deadlines and assignments.':'Start the API with npm run dev:api, then select Reload server data.'}</p></Panel>:<fieldset className="workspace-content" disabled={!!backend.error}>
      {page==='Dashboard'&&(user.id.startsWith('student-')?<><Heading eyebrow="YOUR STUDENT WORKSPACE" title={'Welcome, '+user.name.split(' ')[0]+'.'} subtitle="A fresh start for your academic life."/><Panel title="Your workspace is ready"><p>You can start organizing personal deadlines now. Your marks and attendance will appear when your college connects your enrolled student records.</p><button className="primary" onClick={()=>navigate('Deadlines')}>Organize my deadlines →</button><p className="footnote">If you received an invitation for existing records, use that invitation when creating your college account, or contact your administrator for help.</p></Panel></>:<Dashboard displayName={user.name} teacher={role==='Teacher'} deadlines={studentDeadlines} setDeadlines={setStudentDeadlines} navigate={navigate} academic={backend.academic!.data} assessments={backend.academic!.assessments} availablePapers={papers.filter(paper=>paper.released&&paper.completed).length}/>)}
      {role==='Student'&&page==='Deadlines'&&<Deadlines deadlines={studentDeadlines} setDeadlines={setStudentDeadlines} notify={notify}/>}
      {role==='Student'&&page==='Question Papers'&&(reviewId?<PaperReview paper={papers.find(p=>p.id===reviewId)!} back={()=>setReviewId(null)} notify={notify}/>:<PaperLibrary papers={papers} review={setReviewId} notify={notify}/>)}
      {role==='Student'&&page==='Marks'&&<StudentMarks student={backend.academic!.data.students[0]} exportReport={()=>exportReport('marks')}/>}
      {role==='Student'&&page==='Attendance'&&<StudentAttendance student={backend.academic!.data.students[0]} exportReport={()=>exportReport('attendance')}/>}
      {role==='Teacher'&&page==='Question Paper Uploads'&&<PaperUpload papers={papers} setPapers={setPapers} notify={notify}/>}
      {role==='Teacher'&&page==='Attendance Tracker'&&<AttendanceTracker resources={backend.academic!} saving={backend.saving} notify={notify} onDirtyChange={setAcademicDraftDirty}/>}
      {role==='Teacher'&&page==='Class Overview'&&<ClassOverview resources={backend.academic!} exportReport={()=>exportReport('marks')}/>}
      {role==='Teacher'&&page==='Deadlines Manager'&&<TeacherDeadlines resources={backend.teacher!} flush={backend.flush} notify={notify}/>}
      {role==='Teacher'&&page==='Student Marks Entry'&&<MarksEntry resources={backend.academic!} saving={backend.saving} notify={notify} onDirtyChange={setAcademicDraftDirty}/>}
      {page==='Profile'&&<Profile user={user}/>}
      {page==='Help & resources'&&<><Heading eyebrow="HELP & RESOURCES" title="A little help goes a long way." subtitle="Explore your academic workspace."/><Panel title="Using Scholarly"><p>Your account opens the workspace assigned to you. Track deadlines, review papers, and explore your marks and attendance.</p><p>This is a local demonstration using the sample semester from Figma. Deadlines, assignments, teaching tasks, drafts, attendance sessions and marks are saved by the local API. Email and password sign-in protects your workspace. Teachers join through administrator-issued invitations. Live AI services are not connected. Papers, profile and personal question reviews still use browser storage.</p><p>Teacher marks entry is a functional editor; matching its remaining Figma frame is pending design access. Sample archive PDFs have no source document attached; upload a PDF from the teacher workspace to try viewing and downloading.</p></Panel></>}
      </fieldset>}
    </main><footer className="demo-footer">Academic records and deadlines in SQLite · Papers and profile use browser data</footer></div>
  </div>{toast&&<div className="toast" role="status"><Icon name="CircleCheck"/>{toast}<button onClick={()=>setToast('')} aria-label="Dismiss notification">×</button></div>}</>;
}

function Dashboard({displayName,teacher,deadlines,setDeadlines,navigate,academic,assessments,availablePapers}:{displayName:string;teacher:boolean;deadlines:typeof initialDeadlines;setDeadlines:(d:typeof initialDeadlines)=>void;navigate:(page:string)=>void;academic:AcademicSnapshot;assessments:Assessment[];availablePapers:number}){
  const student=academic.students[0];
  const totalHeld=academic.students.reduce((sum,row)=>sum+row.held,0);
  const totalAttended=academic.students.reduce((sum,row)=>sum+row.attended,0);
  const totalMarks=academic.students.reduce((sum,row)=>sum+row.totalEarned,0);
  const maxMarks=academic.students.reduce((sum,row)=>sum+row.totalPossible,0);
  const classAverage=maxMarks?(totalMarks/maxMarks*100).toFixed(1)+'%':'—';
  const classAttendance=totalHeld?(totalAttended/totalHeld*100).toFixed(1)+'%':'—';
  const alerts=academic.students.filter(row=>row.subjects.some(subject=>subject.attendancePercent<75)).length;
  const pendingScores=assessments.flatMap(assessment=>Object.values(assessment.scores)).filter(score=>score===null).length;

  const [day,setDay]=useState(0);
  const upcoming=deadlines.filter(d=>d.status!=='Completed').sort((a,b)=>a.date.localeCompare(b.date)).slice(0,3);
  return <><Heading eyebrow="MONDAY, FEBRUARY 16" title={teacher?'Welcome back, '+displayName+'.':'A good day to make progress, '+displayName.split(' ')[0]+' 👋'} subtitle={teacher?'A clear view of your classes, your students and what needs you next.':'Here’s your academic week at a glance. You’ve got this.'} action={teacher?<span className="static-select">CS 2A · Semester 4</span>:<button onClick={()=>document.getElementById('schedule')?.scrollIntoView({behavior:'smooth',block:'center'})}><Icon name="CalendarDays"/>View my schedule</button>}/>
  <Metrics items={teacher?[
    {label:'Students in CS 2A',value:String(academic.students.length),note:'Enrolled demo roster',icon:'UserRound',tone:'muted'},
    {label:'Class average',value:classAverage,note:'Available published scores',icon:'ChartNoAxesCombined1'},
    {label:'Class attendance',value:classAttendance,note:alerts+' students need a check-in',icon:'CalendarCheck1',tone:'amber-text'},
    {label:'Scores to enter',value:String(pendingScores).padStart(2,'0'),note:'Your assigned subjects',icon:'Files1',tone:'muted'}
  ]:[
    {label:'Overall attendance',value:student.attendancePercent.toFixed(1)+'%',note:'Calculated from saved class records',icon:'CalendarCheck1'},
    {label:'Semester average',value:student.semesterAverage===null?'—':student.semesterAverage.toFixed(1)+'%',note:'Available published scores',icon:'ChartNoAxesCombined1'},
    {label:'Upcoming deadlines',value:String(deadlines.filter(d=>d.status!=='Completed').length).padStart(2,'0'),note:'2 due in the next 48 hours',icon:'Clock3',tone:'amber-text'},
    {label:'Papers to practice',value:String(availablePapers),note:'Available in the local paper library',icon:'Files1',tone:'muted'}
  ]}/>
  <div className="two-column"><div className="stack">{teacher?<Panel title="Class progress" subtitle="CS 2A · Semester 4" action={<button className="text-button" onClick={()=>navigate('Class Overview')}>Open class overview →</button>}><AcademicChart students={academic.students}/><div className="callout green">{academic.students.filter(row=>(row.semesterAverage??0)>=75).length} students have a published average of at least 75%.</div></Panel>:<Panel className="upcoming" title="Upcoming deadlines" subtitle="A little planning goes a long way." action={<button className="text-button" onClick={()=>navigate('Deadlines')}>View all →</button>}>{upcoming.map(d=><div className="deadline-row" key={d.id}><input type="checkbox" aria-label={'Complete '+d.title} onChange={()=>setDeadlines(deadlines.map(x=>x.id===d.id?{...x,status:'Completed'}:x))}/><div className="grow"><strong>{d.title}</strong><small>{d.subject} · {d.origin==='Personal'?'Your personal goal':'Dr. Maya Chen'}</small></div><Badge tone={d.origin==='Personal'?'blue':'purple'}>{d.origin==='Personal'?'Personal':'Assigned'}</Badge><small className={d.id==='1'?'amber-text':''}>{d.id==='1'?'Tomorrow':new Date(d.date+'T12:00:00').toLocaleDateString('en-GB',{day:'2-digit',month:'short'})}</small></div>)}<div className="callout"><Icon name="CircleCheck"/>You’ve completed {deadlines.filter(d=>d.status==='Completed').length+6} of {deadlines.length+6} deadlines this month.</div></Panel>}
  {teacher?<Panel title="Your action queue" subtitle="A few small steps to keep your class moving." action={<Badge>3 priorities</Badge>}>{[[pendingScores?'Enter '+pendingScores+' remaining scores':'Review assessment scores','Your assigned subjects · Database records','Student Marks Entry','Enter marks'],['Release a completed test paper','Data Structures · Unit Test 3 · awaiting publication','Question Paper Uploads','Review paper'],['Check in with '+alerts+' students','Attendance below 75% in at least one subject','Class Overview','View students']].map(([a,b,c,d])=><div className="deadline-row" key={a}><div className="grow"><strong>{a}</strong><small>{b}</small></div><button className="text-button" onClick={()=>navigate(c)}>{d} →</button></div>)}</Panel>:<Panel title="Your learning curve" subtitle="Available published assessment scores" action={<button className="text-button" onClick={()=>navigate('Marks')}>View marks →</button>}><AcademicChart students={[student]}/></Panel>}</div>
  <div className="stack"><div id="schedule"><Panel title={teacher?'Today’s teaching schedule':'Your schedule'} subtitle={teacher?'3 sessions · Monday, 16 Feb':'February 2026'} action={<div className="calendar-nav"><button aria-label="Previous day" onClick={()=>setDay(Math.max(0,day-1))}>‹</button><button aria-label="Next day" onClick={()=>setDay(Math.min(6,day+1))}>›</button></div>}>{!teacher&&<div className="week-strip">{['M','T','W','T','F','S','S'].map((d,i)=><button key={i} aria-label={'February '+(16+i)} className={day===i?'selected':''} onClick={()=>setDay(i)}>{d}<span>{16+i}</span></button>)}</div>}{day<5?[['09:00','Data Structures','Room B-204 · Lecture'],['11:00','Database Systems','Lab C-102 · Practical'],['14:00','Mathematics IV','Room A-301 · Tutorial']].map(([time,subject,room],i)=><div className="schedule-row" key={time}><time>{time}</time><div className="grow"><strong>{subject}</strong><small>{room}</small></div>{i===0&&<Badge>Up next</Badge>}</div>):<div className="empty-state">No classes scheduled. Make some time for yourself.</div>}{teacher&&<button className="primary full-width" onClick={()=>navigate('Attendance Tracker')}>Take attendance</button>}</Panel></div>
  {teacher?<Panel title="Next common deadline" subtitle="Database Systems · CS 2A" action={<Badge tone="amber">Due tomorrow</Badge>}><p className="eyebrow">17 Feb · 11:59 PM</p><h3>Database normalization report</h3><p>28 of 42 submissions</p><button className="text-button" onClick={()=>navigate('Deadlines Manager')}>Manage deadline →</button></Panel>:<Panel title="Recent test scores" subtitle="Your latest results, all in one place." action={<button className="text-button" onClick={()=>navigate('Marks')}>See all →</button>}>{student.subjects.slice(0,3).map(row=><div className="score-row" key={row.subject}><span className="subject-mark">{row.code}</span><div className="grow"><strong>{row.subject}</strong><small>{row.scores[1]===null?'Not published':'Test 2 · Published score'}</small></div><strong>{row.scores[1]??'—'} / 50</strong><Badge tone="green">{gradeFor(row.scores[1]===null?null:row.scores[1]/50*100)}</Badge></div>)}<p className="purple-text focus-note">Official totals update from published teacher scores.</p></Panel>}</div></div></>;
}

function Profile({user}:{user:Account}){return <><Heading eyebrow="YOUR PROFILE" title="Your academic identity." subtitle="Your signed-in account details."/><Panel title="Account information" className="profile-panel"><label>Full name<input readOnly value={user.name}/></label><label>Account ID<input readOnly value={user.id}/></label><label>Role<input readOnly value={user.role}/></label><p className="footnote">Contact your college administrator to connect or update your enrolled academic records.</p></Panel></>;}
