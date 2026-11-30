export const subjects = ['Data Structures', 'Database Systems', 'Mathematics IV', 'Operating Systems', 'Computer Networks'];
export const codes = ['DS', 'DB', 'MA', 'OS', 'CN'];

export function getIsoDate(offsetDays: number = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export type Deadline = { id: string; title: string; subject: string; notes: string; date: string; time: string; origin: 'Personal' | 'Teacher assigned'; status: 'To do' | 'In progress' | 'Completed'; priority: string; assignedBy?: string; recipientIds?: string[]; className?: string };
export const initialDeadlines: Deadline[] = [
  {id:'1',title:'Database normalization report',subject:subjects[1],notes:'Submit your 3NF schema and dependency diagrams.',date:getIsoDate(1),time:'23:59',origin:'Teacher assigned',status:'To do',priority:'High'},
  {id:'2',title:'Probability problem set',subject:subjects[2],notes:'Exercises 4.1–4.8, including Bayes’ theorem.',date:getIsoDate(3),time:'17:00',origin:'Teacher assigned',status:'To do',priority:'Medium'},
  {id:'3',title:'Practice a timed mock test',subject:subjects[0],notes:'Attempt the 2024 paper in 90 minutes.',date:getIsoDate(7),time:'18:00',origin:'Personal',status:'To do',priority:'Medium'},
  {id:'4',title:'Revise trees & graph traversal',subject:subjects[0],notes:'Review BFS, DFS and binary search tree operations.',date:getIsoDate(2),time:'19:00',origin:'Personal',status:'In progress',priority:'High'},
  {id:'5',title:'Process scheduling lab',subject:subjects[3],notes:'Compare round-robin and shortest job first.',date:getIsoDate(4),time:'23:59',origin:'Teacher assigned',status:'In progress',priority:'Medium'},
  {id:'6',title:'Network topology worksheet',subject:subjects[4],notes:'Complete the subnetting and routing exercises.',date:getIsoDate(6),time:'17:00',origin:'Teacher assigned',status:'In progress',priority:'Medium'},
  {id:'7',title:'SQL practice: joins & queries',subject:subjects[1],notes:'Solved all 20 practice queries.',date:getIsoDate(-1),time:'17:00',origin:'Personal',status:'Completed',priority:'Low'},
  {id:'8',title:'Linked list implementation',subject:subjects[0],notes:'Source code and complexity notes submitted.',date:getIsoDate(-2),time:'17:00',origin:'Teacher assigned',status:'Completed',priority:'Medium'},
];
export const marks = [[35,38,41],[43,44,45],[40,41,42],[42,42,42],[39,41,43]];
export const attendance = [[36,40],[34,42],[29,40],[35,40],[26,28]];
export const students = [
  {name:'Alex Johnson',initials:'AJ',average:82.4,attendance:84.2,trend:6.2},
  {name:'Emma Wilson',initials:'EW',average:91.2,attendance:95.1,trend:3.4},
  {name:'Liam Patel',initials:'LP',average:68.6,attendance:72.3,trend:-2.8},
  {name:'Olivia Brown',initials:'OB',average:88.6,attendance:92.4,trend:4.1},
  {name:'Noah Davis',initials:'ND',average:64.2,attendance:70.8,trend:-4.2},
  {name:'Ava Martinez',initials:'AM',average:80.4,attendance:88.3,trend:5},
  {name:'Ethan Taylor',initials:'ET',average:75.8,attendance:81.4,trend:1.6},
  {name:'Sophia Clark',initials:'SC',average:93.4,attendance:96.2,trend:2.2},
];
export type Paper = {id:string;subject:string;className?:string;title:string;year:string;type:'Previous year'|'Recent test';completed:boolean;released:boolean;file?:string};
export const initialPapers: Paper[] = [
  {id:'ds3',subject:subjects[0],title:'Unit Test 3',year:'2026',type:'Recent test',completed:true,released:false},
  {id:'ds2',subject:subjects[0],title:'Unit Test 2',year:'2026',type:'Recent test',completed:true,released:true},
  {id:'db2',subject:subjects[1],title:'Unit Test 2',year:'2026',type:'Recent test',completed:true,released:true},
  {id:'os3',subject:subjects[3],title:'Unit Test 3',year:'2026',type:'Recent test',completed:false,released:false},
  ...[0,1,2,0].map((i,j)=>({id:'archive'+j,subject:subjects[i],title:'End semester',year:j===3?'2024':'2025',type:'Previous year' as const,completed:true,released:true})),
];
export const questions = [
  {topic:'Arrays & operations',description:'Trace array insertion and deletion.',max:8,score:8},
  {topic:'Linked lists',description:'Implement a doubly linked list.',max:8,score:8},
  {topic:'Binary trees',description:'Construct and traverse a binary tree.',max:10,score:6},
  {topic:'Graph algorithms',description:'Compare BFS and DFS traversals.',max:10,score:4},
  {topic:'Hashing',description:'Resolve collisions with chaining.',max:8,score:6},
  {topic:'Time complexity',description:'Find the asymptotic complexity.',max:6,score:6},
];
export function dateLabel(value:string) { return new Date(value+'T12:00:00').toLocaleDateString('en-GB',{day:'2-digit',month:'short'}); }
export function downloadText(name:string, text:string, type='text/csv') {
  const url=URL.createObjectURL(new Blob([text],{type})); const link=document.createElement('a'); link.href=url; link.download=name; link.click(); setTimeout(()=>URL.revokeObjectURL(url),1000);
}
