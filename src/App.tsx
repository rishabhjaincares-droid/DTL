import { useEffect, useRef, useState } from 'react';
import {
  createInstitute,
  fetchNotifications,
  fetchPapers,
  joinInstituteByCode,
  markNotificationRead,
  regenerateInstituteTeacherCode,
  updateStudentRollNo,
  useBackendWorkspace,
  type InstituteInfo,
  type ServerNotification,
  type StudentCourse,
  type TeacherCourse
} from './backend';
import { PeerChat } from './PeerChat';
import { downloadText, getIsoDate, initialDeadlines, initialPapers, subjects, type Paper } from './data';
import { gradeFor, type AcademicSnapshot, type AcademicStudent, type Assessment } from './academic-data';
import type { PlannerState } from './PlannerPanel';
import ShinyText from './components/react-bits/ShinyText';
import {
  Badge,
  Heading,
  Icon,
  Metrics,
  Panel,
  Select,
  ThemeProvider,
  useTheme,
  ThemeToggle,
  ClickSpark,
  Magnet,
  GradientText,
  SpotlightCard
} from './ui';
import { Deadlines } from './Deadlines';
import { TeacherDeadlines } from './TeacherDeadlines';
import { PaperLibrary, PaperReview, PaperUpload } from './Papers';
import { AcademicChart, AttendanceTracker, ClassOverview, MarksEntry, StudentAttendance, StudentMarks } from './Records';
import { AuthGate, type Account } from './Auth';
import { StudentClassList, TeacherCourseManager } from './CourseManager';
import { StudentStudyMaterials, TeacherStudyMaterials } from './StudyMaterials';
import {
  GraduationCap,
  CalendarDays,
  Menu,
  X,
  Search,
  LogOut,
  Bell,
  ArrowRight,
  Clock,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  BookOpen,
  KeyRound
} from 'lucide-react';

type Role = 'Student' | 'Teacher';

const studentNav = ['Dashboard', 'Deadlines', 'My Classes', 'Study Materials', 'Question Papers', 'Marks', 'Attendance', 'Peer Chat', 'Profile'];
const teacherNav = [
  'Dashboard',
  'Deadlines Manager',
  'Class Join Codes',
  'Study Materials',
  'Question Paper Uploads',
  'Student Marks Entry',
  'Attendance Tracker',
  'Class Overview'
];
const navIcons = ['LayoutDashboard', 'CalendarClock', 'BookOpen', 'Files', 'Files', 'ChartNoAxesCombined', 'CalendarCheck', 'MessageSquare', 'UserRound'];
const teacherIcons = ['LayoutDashboard', 'CalendarClock', 'KeyRound', 'Files', 'CloudUpload', 'NotebookPen', 'CalendarCheck', 'UsersRound'];

export default function App() {
  return (
    <ThemeProvider>
      <AuthGate>
        {(user, logout) => (
          <AppShell user={user} logout={logout} />
        )}
      </AuthGate>
    </ThemeProvider>
  );
}

function AppShell({ user, logout }: { user: Account; logout: () => Promise<void> }) {
  const { isDark } = useTheme();

  return (
    <ClickSpark
      sparkColor={isDark ? 'rgba(129, 140, 248, 0.8)' : 'rgba(99, 102, 241, 0.8)'}
      sparkSize={10}
      sparkRadius={15}
      sparkCount={8}
      duration={400}
    >
      <WorkspaceApp key={user.id} user={user} logout={logout} />
    </ClickSpark>
  );
}

function WorkspaceApp({ user, logout }: { user: Account; logout: () => Promise<void> }) {
  const { isDark } = useTheme();

  const initialRoute = () => {
    const [requestedRole, page] = location.hash.slice(1).split('/');
    let decoded = 'Dashboard';
    try {
      decoded = decodeURIComponent(page || 'Dashboard');
    } catch {
      /* Invalid routes return to the dashboard. */
    }
    return { role: user.role, page: requestedRole === user.role ? decoded : 'Dashboard' };
  };

  const [route, setRoute] = useState(initialRoute);
  useEffect(() => {
    history.replaceState(null, '', '#' + route.role + '/' + encodeURIComponent(route.page));
  }, [route]);

  const [academicDraftDirty, setAcademicDraftDirty] = useState(false);
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (academicDraftDirty) event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [academicDraftDirty]);

  const { role, page } = route;
  const backend = useBackendWorkspace(role);
  const deadlines = backend.workspace?.user.role === role ? backend.workspace.deadlines : [];
  const setDeadlines = backend.setDeadlines;
  const studentDeadlines = deadlines;
  const setStudentDeadlines = (next: typeof initialDeadlines) => setDeadlines(next);
  const initials = user.name
    .split(' ')
    .map(value => value[0])
    .slice(0, 2)
    .join('');

  const [signingOut, setSigningOut] = useState(false);
  async function signOut() {
    if (academicDraftDirty && !window.confirm('Sign out without saving your attendance or mark changes?')) return;
    setSigningOut(true);
    try {
      await logout();
    } catch {
      notify('Could not sign out. Check your connection and try again.');
    } finally {
      setSigningOut(false);
    }
  }

  const screenIconSource =
    role === 'Teacher' && page === 'Deadlines Manager'
      ? '4-61156'
      : role === 'Student' && page === 'Deadlines'
      ? '4-59423'
      : role === 'Student' && page === 'Question Papers'
      ? '4-59678'
      : role === 'Teacher'
      ? '4-60933'
      : 'student';

  const [papers, setPapers] = useState<Paper[]>(initialPapers);
  const [serverNotifs, setServerNotifs] = useState<ServerNotification[]>([]);
  useEffect(() => {
    let active = true;
    void fetchPapers()
      .then(list => {
        if (active) setPapers(list);
      })
      .catch(() => {});
    void fetchNotifications()
      .then(list => {
        if (active) setServerNotifs(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user.id, backend.workspace?.revision]);
  const [toast, setToast] = useState('');
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [notice, setNotice] = useState(false);
  const [reviewId, setReviewId] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const searchBoxRef = useRef<HTMLDivElement>(null);
  const noticeBoxRef = useRef<HTMLDivElement>(null);
  const nav = role === 'Student' ? studentNav : teacherNav;
  const notify = (message: string) => setToast(message);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (searchBoxRef.current && !searchBoxRef.current.contains(target)) setSearchOpen(false);
      if (noticeBoxRef.current && !noticeBoxRef.current.contains(target)) setNotice(false);
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  function navigate(next: string, nextRole: Role = role) {
    if (nextRole !== user.role) return;
    if (academicDraftDirty && next !== page && !window.confirm('Leave without saving your attendance or mark changes?'))
      return;
    location.hash = user.role + '/' + encodeURIComponent(next);
    setRoute({ role: user.role, page: next });
    setReviewId(null);
    setMenuOpen(false);
    setQuery('');
    setSearchOpen(false);
    window.scrollTo(0, 0);
  }

  useEffect(() => {
    const onHash = () => {
      setRoute(initialRoute());
      setReviewId(null);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    document.title = page + ' | scholarly.';
  }, [page]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(''), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        searchRef.current?.focus();
      }
      if (e.key === 'Escape') {
        setSearchOpen(false);
        setNotice(false);
        setMenuOpen(false);
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);

  const exportReport = (kind: 'marks' | 'attendance' = 'marks') => {
    const rows: (string | number | null)[][] = [
      kind === 'marks'
        ? ['Student', 'Roll No', 'Subject', 'Test 1', 'Test 2', 'Course', 'Published Total', 'Grade']
        : ['Student', 'Roll No', 'Subject', 'Attended', 'Held', 'Attendance %', 'Status']
    ];
    for (const student of backend.workspace?.academics.students ?? []) {
      for (const row of student.subjects) {
        rows.push(
          kind === 'marks'
            ? [
                student.name,
                student.rollNo || student.id,
                row.subject,
                ...row.scores,
                row.total,
                row.grade
              ]
            : [
                student.name,
                student.rollNo || student.id,
                row.subject,
                row.attended,
                row.held,
                row.attendancePercent.toFixed(1)
              ]
        );
      }
    }
    downloadText(
      'scholarly-' + kind + '.csv',
      rows.map(row => row.map(cell => `"${String(cell ?? '—').replace(/"/g, '""')}"`).join(',')).join('\n')
    );
    notify(`Downloaded ${kind} summary CSV.`);
  };

  const rawCourses = backend.workspace?.courses ?? [];
  const pendingJoinCount =
    role === 'Teacher'
      ? (rawCourses as TeacherCourse[]).reduce((sum, c) => sum + (c.pendingCount ?? 0), 0)
      : (rawCourses as StudentCourse[]).filter(c => c.status === 'pending').length;

  const dueSoonIso = getIsoDate(2);
  const notifications: { id: string; serverId?: string; title: string; detail: string; tone: 'amber' | 'purple' | 'green'; dest: string }[] = [
    ...serverNotifs
      .filter(n => !n.read)
      .slice(0, 6)
      .map(n => ({
        id: 'srv-' + n.id,
        serverId: n.id,
        title: n.title,
        detail: n.detail,
        tone: (n.kind === 'submission' || n.kind === 'intervention' ? 'amber' : n.kind === 'feedback' ? 'green' : 'purple') as
          | 'amber'
          | 'purple'
          | 'green',
        dest: n.dest
      })),
    ...(!backend.workspace || !backend.academic
      ? []
      : role === 'Teacher'
        ? [
            ...(pendingJoinCount > 0
              ? [
                  {
                    id: 'notif-join',
                    title: `${pendingJoinCount} pending class request${pendingJoinCount === 1 ? '' : 's'}`,
                    detail: 'Students awaiting enrollment approval',
                    tone: 'amber' as const,
                    dest: 'Class Join Codes'
                  }
                ]
              : []),
            ...(backend.workspace.assessments.filter(a => !a.published).length > 0
              ? [
                  {
                    id: 'notif-marks',
                    title: `${backend.workspace.assessments.filter(a => !a.published).length} unpublished assessment${
                      backend.workspace.assessments.filter(a => !a.published).length === 1 ? '' : 's'
                    }`,
                    detail: 'Ready to review and publish marks',
                    tone: 'purple' as const,
                    dest: 'Student Marks Entry'
                  }
                ]
              : []),
            ...(papers.filter(p => p.type === 'Recent test' && (!p.completed || !p.released)).length > 0
              ? [
                  {
                    id: 'notif-papers',
                    title: `${papers.filter(p => p.type === 'Recent test' && (!p.completed || !p.released)).length} locked test paper${
                      papers.filter(p => p.type === 'Recent test' && (!p.completed || !p.released)).length === 1 ? '' : 's'
                    }`,
                    detail: 'Release to unlock student review',
                    tone: 'purple' as const,
                    dest: 'Question Paper Uploads'
                  }
                ]
              : []),
            ...(backend.academic.data.students.filter(s => s.subjects.some(sub => sub.attendancePercent < 75)).length > 0
              ? [
                  {
                    id: 'notif-risk',
                    title: `${
                      backend.academic.data.students.filter(s => s.subjects.some(sub => sub.attendancePercent < 75)).length
                    } student${
                      backend.academic.data.students.filter(s => s.subjects.some(sub => sub.attendancePercent < 75)).length === 1
                        ? ''
                        : 's'
                    } below 75% attendance`,
                    detail: 'Assign targeted support in Class Overview',
                    tone: 'amber' as const,
                    dest: 'Class Overview'
                  }
                ]
              : [])
          ]
        : [
            ...deadlines
              .filter(d => d.status !== 'Completed' && d.date <= dueSoonIso)
              .slice(0, 3)
              .map(d => ({
                id: 'notif-dl-' + d.id,
                title: d.title,
                detail: `${d.subject} · Due ${d.date}`,
                tone: 'amber' as const,
                dest: 'Deadlines'
              })),
            ...(backend.academic.data.students[0]?.subjects.filter(s => s.attendancePercent < 75).length
              ? [
                  {
                    id: 'notif-att',
                    title: `${backend.academic.data.students[0].subjects.filter(s => s.attendancePercent < 75).length} subject(s) below 75% attendance`,
                    detail: 'Check recovery classes needed',
                    tone: 'amber' as const,
                    dest: 'Attendance'
                  }
                ]
              : []),
            ...(pendingJoinCount > 0
              ? [
                  {
                    id: 'notif-pending-cls',
                    title: `${pendingJoinCount} class request${pendingJoinCount === 1 ? '' : 's'} pending`,
                    detail: 'Awaiting teacher approval',
                    tone: 'purple' as const,
                    dest: 'My Classes'
                  }
                ]
              : []),
            ...papers
              .filter(p => p.type === 'Recent test' && p.completed && p.released)
              .slice(0, 1)
              .map(p => ({
                id: 'notif-rel-' + p.id,
                title: `${p.subject} · ${p.title} unlocked`,
                detail: 'Available for review & adaptive drill',
                tone: 'green' as const,
                dest: 'Question Papers'
              }))
          ])
  ];

  const results = !query.trim()
    ? []
    : [
        ...nav
          .filter(item => item.toLowerCase().includes(query.toLowerCase()))
          .map(item => ({ kind: 'Navigation', title: item, action: () => navigate(item) })),
        ...subjects
          .filter(item => item.toLowerCase().includes(query.toLowerCase()))
          .map(item => ({
            kind: 'Subject',
            title: item,
            action: () => navigate(role === 'Student' ? 'Marks' : 'Student Marks Entry')
          })),
        ...deadlines
          .filter(d => d.title.toLowerCase().includes(query.toLowerCase()))
          .map(d => ({
            kind: 'Deadline',
            title: d.title,
            action: () => navigate(role === 'Student' ? 'Deadlines' : 'Deadlines Manager')
          })),
        ...papers
          .filter(p => (p.title + ' ' + p.subject).toLowerCase().includes(query.toLowerCase()))
          .map(p => ({
            kind: 'Paper',
            title: `${p.subject} · ${p.title}`,
            action: () => navigate(role === 'Student' ? 'Question Papers' : 'Question Paper Uploads')
          })),
        ...(role === 'Teacher' && backend.academic
          ? backend.academic.data.students
              .filter(s => (s.name + ' ' + s.id).toLowerCase().includes(query.toLowerCase()))
              .map(s => ({
                kind: 'Student',
                title: `${s.name} (${s.id})`,
                action: () => navigate('Class Overview')
              }))
          : [])
      ].slice(0, 6);

  return (
    <>
      <a
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:px-4 focus:py-2 focus:bg-indigo-600 focus:text-white focus:rounded-xl focus:shadow-lg"
        href="#content"
        onClick={e => {
          e.preventDefault();
          document.getElementById('content')?.focus();
        }}
      >
        Skip to content
      </a>

      <div className="flex min-h-screen bg-slate-50 dark:bg-[#080c14] font-sans text-slate-900 dark:text-slate-100 antialiased transition-colors duration-250">
        {/* Sidebar */}
        <aside
          className={`fixed inset-y-0 left-0 z-40 w-64 bg-white dark:bg-[#0b101c] border-r border-slate-200/80 dark:border-white/10 p-6 flex flex-col justify-between transition-all duration-300 md:translate-x-0 md:static md:h-screen md:sticky md:top-0 ${
            menuOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
          }`}
        >
          <div className="space-y-6">
            <a
              href={'#' + role + '/Dashboard'}
              className="flex items-center gap-2.5 text-xl font-bold tracking-tight text-slate-900 dark:text-white group"
              onClick={e => {
                e.preventDefault();
                navigate('Dashboard');
              }}
            >
              <span className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shadow-xs transition-transform group-hover:scale-105">
                <GraduationCap size={18} />
              </span>
              <GradientText
                colors={isDark ? ['#818cf8', '#c084fc', '#38bdf8'] : ['#4f46e5', '#7c3aed', '#2563eb']}
                animationSpeed={5}
                className="font-bold tracking-tight text-lg"
              >
                scholarly.
              </GradientText>
            </a>

            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1.5">
                YOUR WORKSPACE
              </p>
              <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                <span className="font-semibold text-slate-900 dark:text-white">{role}</span>
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500" />
                <span className="text-[11px] text-slate-400 dark:text-slate-500 truncate">
                  {backend.workspace?.institute?.code || 'SCHOLAR'}
                </span>
              </div>
              {backend.workspace?.institute?.name && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                  {backend.workspace.institute.name}
                </p>
              )}
            </div>

            <nav aria-label="Main navigation" className="space-y-1">
              {nav.map((item, i) => {
                const active = page === item;
                return (
                  <a
                    key={item}
                    href={'#' + role + '/' + encodeURIComponent(item)}
                    className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-medium transition-all duration-150 ${
                      active
                        ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-semibold shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/70 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white'
                    }`}
                    aria-current={active ? 'page' : undefined}
                    onClick={e => {
                      e.preventDefault();
                      navigate(item);
                    }}
                  >
                    <div className="flex items-center gap-3">
                      <Icon
                        name={(role === 'Student' ? navIcons : teacherIcons)[i]}
                        source={screenIconSource}
                        className={active ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400 dark:text-slate-500'}
                      />
                      <span>{item}</span>
                    </div>
                    {item === 'Deadlines' && studentDeadlines.filter(x => x.status !== 'Completed').length > 0 && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100/80 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300">
                        {studentDeadlines.filter(x => x.status !== 'Completed').length}
                      </span>
                    )}
                    {item === 'Class Join Codes' && role === 'Teacher' && pendingJoinCount > 0 && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300">
                        {pendingJoinCount}
                      </span>
                    )}
                  </a>
                );
              })}
            </nav>
          </div>

          <div className="space-y-4 pt-6 border-t border-slate-200/70 dark:border-white/10">
            <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-100 dark:border-white/5">
              <span className="w-8 h-8 rounded-full bg-indigo-100/80 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-bold text-xs flex items-center justify-center shrink-0">
                {initials}
              </span>
              <div className="min-w-0 flex-1">
                <strong className="block text-xs font-semibold text-slate-900 dark:text-white truncate">
                  {user.name}
                </strong>
                <small className="block text-[11px] text-slate-400 dark:text-slate-500 truncate">
                  {backend.workspace?.user.rollNo || user.id}
                </small>
              </div>
            </div>

            <button
              onClick={signOut}
              disabled={signingOut}
              className="w-full flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-xl hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
            >
              <LogOut size={14} />
              <span>{signingOut ? 'Signing out…' : 'Sign out'}</span>
            </button>
          </div>
        </aside>

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Top Navbar */}
          <header className="h-16 border-b border-slate-200/80 dark:border-white/10 bg-white/80 dark:bg-[#0b101c]/80 backdrop-blur-md sticky top-0 z-30 px-4 sm:px-8 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                className="md:hidden p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5"
                onClick={() => setMenuOpen(!menuOpen)}
                aria-label="Toggle navigation menu"
              >
                {menuOpen ? <X size={18} /> : <Menu size={18} />}
              </button>
              <div className="hidden sm:flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <span>{role}</span>
                <span className="text-slate-300 dark:text-slate-600">/</span>
                <span className="text-slate-900 dark:text-white">{page}</span>
              </div>
            </div>

            <div className="flex items-center gap-3 flex-1 max-w-md justify-end">
              <div ref={searchBoxRef} className="relative w-full max-w-xs">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  ref={searchRef}
                  value={query}
                  onChange={e => {
                    setQuery(e.target.value);
                    setSearchOpen(true);
                  }}
                  onFocus={() => setSearchOpen(true)}
                  placeholder="Quick search… (Ctrl + K)"
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />

                {searchOpen && results.length > 0 && (
                  <div className="absolute top-full left-0 right-0 mt-2 bg-white dark:bg-[#101625] rounded-2xl border border-slate-200/80 dark:border-white/10 shadow-2xl p-2 z-50 space-y-1">
                    {results.map((res, i) => (
                      <button
                        key={i}
                        onClick={res.action}
                        className="w-full flex items-center justify-between p-2 rounded-xl text-xs hover:bg-slate-50 dark:hover:bg-white/5 text-left"
                      >
                        <span className="font-semibold text-slate-900 dark:text-white truncate">{res.title}</span>
                        <span className="text-[10px] text-slate-400 uppercase font-mono shrink-0 ml-2">{res.kind}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <ThemeToggle />

              <div ref={noticeBoxRef} className="relative">
                <button
                  className="relative p-2 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#101625] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-white/5 shadow-2xs"
                  onClick={() => setNotice(!notice)}
                  aria-label="View notifications"
                  aria-expanded={notice}
                >
                  <Bell size={15} />
                  {notifications.length > 0 && (
                    <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-indigo-600" />
                  )}
                </button>

                {notice && (
                  <div
                    role="region"
                    aria-label="Workspace notifications"
                    className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] bg-white dark:bg-[#101625] rounded-2xl border border-slate-200/80 dark:border-white/10 shadow-2xl p-3 z-50 space-y-2"
                  >
                    <div className="flex items-center justify-between px-1 pb-1 border-b border-slate-100 dark:border-white/10">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">Notifications</span>
                      <Badge tone={notifications.length ? 'purple' : 'neutral'}>
                        {notifications.length} active
                      </Badge>
                    </div>
                    {notifications.length === 0 ? (
                      <p className="text-xs text-slate-400 dark:text-slate-500 py-4 text-center">
                        All caught up. No urgent alerts right now.
                      </p>
                    ) : (
                      <div className="space-y-1.5 max-h-72 overflow-y-auto">
                        {notifications.map(n => (
                          <button
                            key={n.id}
                            onClick={() => {
                              if (n.serverId) {
                                void markNotificationRead(n.serverId).catch(() => {});
                                setServerNotifs(prev => prev.map(x => (x.id === n.serverId ? { ...x, read: true } : x)));
                              }
                              setNotice(false);
                              navigate(n.dest);
                            }}
                            className="w-full text-left p-2.5 rounded-xl bg-slate-50/70 dark:bg-white/5 hover:bg-indigo-50/70 dark:hover:bg-indigo-950/40 border border-slate-100 dark:border-white/10 transition-colors flex items-start justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <strong className="block text-xs font-semibold text-slate-900 dark:text-white truncate">
                                {n.title}
                              </strong>
                              <small className="block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                {n.detail}
                              </small>
                            </div>
                            <ArrowRight size={12} className="text-indigo-500 shrink-0 mt-1" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </header>

          {/* Toast Notification */}
          {toast && (
            <div className="sticky top-16 z-20 px-8 py-2.5 bg-indigo-600 text-white text-xs font-medium flex items-center justify-between shadow-xs animate-in slide-in-from-top duration-200">
              <span className="flex items-center gap-2">
                <CheckCircle2 size={14} />
                <span>{toast}</span>
              </span>
              <button onClick={() => setToast('')} className="p-0.5 hover:opacity-80">
                <X size={14} />
              </button>
            </div>
          )}

          {/* Unsaved Changes Banner */}
          {academicDraftDirty && (
            <div className="px-8 py-2 bg-amber-500 text-white text-xs font-semibold flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <AlertTriangle size={14} />
                <span>You have unsaved academic record edits. Be sure to save before navigating away.</span>
              </span>
            </div>
          )}

          {/* View Container */}
          <main id="content" tabIndex={-1} className="flex-1 p-6 sm:p-8 max-w-7xl w-full mx-auto outline-none">
            {!backend.ready || !backend.workspace || !backend.academic ? (
              <Panel title={backend.loading ? 'Connecting to your workspace…' : 'Workspace unavailable'}>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {backend.loading
                    ? 'Loading your academic records, deadlines, and assignments.'
                    : backend.error || 'Unable to connect to the backend database.'}
                </p>
                {backend.error && (
                  <button
                    onClick={backend.reload}
                    className="mt-4 px-4 py-2 bg-indigo-600 text-white rounded-xl text-xs font-semibold"
                  >
                    Retry connection
                  </button>
                )}
              </Panel>
            ) : (
              <>
                {page === 'Dashboard' && (
                  <DashboardView
                    user={user}
                    navigate={navigate}
                    academic={backend.academic.data}
                    assessments={backend.workspace.assessments}
                    deadlines={deadlines}
                    setDeadlines={setDeadlines}
                    papers={papers}
                    courses={rawCourses}
                    attendanceSessions={backend.academic.attendanceSessions}
                    classes={backend.workspace.classes ?? ['CS 2A']}
                    notify={notify}
                    review={(id: string) => {
                      setReviewId(id);
                      navigate(role === 'Student' ? 'Question Papers' : 'Question Paper Uploads');
                    }}
                  />
                )}

                {page === 'Deadlines' && (
                  <Deadlines
                    deadlines={deadlines}
                    setDeadlines={setStudentDeadlines}
                    notify={notify}
                    availableSubjects={(() => {
                      const approved = (backend.workspace.courses || [])
                        .filter(c => !('enrollmentStatus' in c) || c.enrollmentStatus === 'approved' || !c.enrollmentStatus)
                        .map(c => c.subject)
                        .filter(Boolean);
                      return approved.length ? Array.from(new Set(approved)) : backend.workspace.subjects;
                    })()}
                  />
                )}

                {page === 'My Classes' && (
                  <StudentClassList
                    courses={(backend.workspace.courses || []) as any}
                    onJoined={backend.reload}
                    notify={notify}
                  />
                )}

                {page === 'Deadlines Manager' && backend.teacher && (
                  <TeacherDeadlines
                    resources={backend.teacher}
                    flush={backend.flush}
                    notify={notify}
                    classes={backend.workspace.classes}
                    courses={rawCourses as TeacherCourse[]}
                    studentsList={backend.academic.data.students}
                  />
                )}

                {page === 'Class Join Codes' && (
                  <TeacherCourseManager
                    courses={(backend.workspace.courses || []) as any}
                    notify={notify}
                    onRefresh={backend.reload}
                  />
                )}

                {page === 'Question Papers' && !reviewId && (
                  <PaperLibrary
                    papers={papers}
                    review={id => setReviewId(id)}
                    notify={notify}
                    availableSubjects={backend.workspace.subjects}
                    studentSubjects={backend.academic.data.students[0]?.subjects ?? []}
                  />
                )}

                {page === 'Question Papers' && reviewId && (
                  <PaperReview
                    paper={papers.find(p => p.id === reviewId) ?? papers[0]}
                    back={() => setReviewId(null)}
                    notify={notify}
                  />
                )}

                {page === 'Question Paper Uploads' && (
                  <PaperUpload
                    papers={papers}
                    setPapers={setPapers}
                    notify={notify}
                    classes={backend.workspace.classes}
                    courses={rawCourses as TeacherCourse[]}
                  />
                )}

                {page === 'Study Materials' && role === 'Student' && (
                  <StudentStudyMaterials notify={notify} />
                )}

                {page === 'Study Materials' && role === 'Teacher' && (
                  <TeacherStudyMaterials
                    classes={backend.workspace.classes}
                    courses={(backend.workspace.courses || []) as any}
                    notify={notify}
                  />
                )}

                {page === 'Marks' && (
                  <StudentMarks
                    student={backend.academic.data.students[0]}
                    exportReport={() => exportReport('marks')}
                  />
                )}

                {page === 'Student Marks Entry' && (
                  <MarksEntry
                    resources={backend.academic}
                    saving={backend.saving}
                    notify={notify}
                    onDirtyChange={setAcademicDraftDirty}
                    classes={backend.workspace.classes}
                    courses={rawCourses as TeacherCourse[]}
                  />
                )}

                {page === 'Attendance' && (
                  <StudentAttendance
                    student={backend.academic.data.students[0]}
                    exportReport={() => exportReport('attendance')}
                  />
                )}

                {page === 'Attendance Tracker' && (
                  <AttendanceTracker
                    resources={backend.academic}
                    saving={backend.saving}
                    notify={notify}
                    onDirtyChange={setAcademicDraftDirty}
                    classes={backend.workspace.classes}
                    courses={rawCourses as TeacherCourse[]}
                    onRefresh={backend.reload}
                  />
                )}

                {page === 'Peer Chat' && (
                  <PeerChat currentUserId={user.id} notify={notify} />
                )}

                {page === 'Profile' && (
                  <Profile
                    user={backend.workspace.user}
                    institute={backend.workspace.institute ?? null}
                    onUpdated={backend.reload}
                    notify={notify}
                  />
                )}

                {page === 'Class Overview' && (
                  <ClassOverview
                    resources={backend.academic}
                    exportReport={() => exportReport('marks')}
                    classes={backend.workspace.classes}
                    onRefresh={backend.reload}
                    notify={notify}
                    onAssignSupport={
                      backend.teacher
                        ? (targetStudent: AcademicStudent) => {
                            const teachable = backend.academic?.data.teachableSubjects ?? [];
                            const weakSubject =
                              [...targetStudent.subjects]
                                .filter(s => (teachable.length ? teachable.includes(s.subject) : subjects.includes(s.subject)))
                                .sort((a, b) => a.attendancePercent - b.attendancePercent)[0]?.subject ??
                              teachable[0] ??
                              subjects[0];
                            const supportId = `support-${targetStudent.id.toLowerCase()}-${Date.now().toString(36)}`;
                            backend.teacher?.setAssignments(prev => [
                              ...prev,
                              {
                                id: supportId,
                                title: `Support check-in: ${weakSubject}`,
                                subject: weakSubject,
                                className: targetStudent.className || 'CS 2A',
                                notes: `Targeted practice & attendance recovery plan for ${targetStudent.name}.`,
                                date: getIsoDate(3),
                                time: '17:00',
                                audience: 'Selected students',
                                recipientIds: [targetStudent.id],
                                remind: true,
                                closed: false,
                                submitted: 0,
                                total: 1
                              }
                            ]);
                            notify(`Targeted support task assigned to ${targetStudent.name} (${weakSubject}).`);
                          }
                        : undefined
                    }
                  />
                )}
              </>
            )}
          </main>
        </div>
      </div>
    </>
  );
}

function DashboardView({
  user,
  navigate,
  academic,
  assessments,
  deadlines,
  setDeadlines,
  papers,
  courses = [],
  attendanceSessions = [],
  classes = ['CS 2A'],
  notify
}: {
  user: Account;
  navigate: (page: string) => void;
  academic: AcademicSnapshot;
  assessments: Assessment[];
  deadlines: typeof initialDeadlines;
  setDeadlines: (d: typeof initialDeadlines) => void;
  papers: typeof initialPapers;
  courses?: (TeacherCourse | StudentCourse)[];
  attendanceSessions?: { id: string; subject: string; className?: string; date: string; slot: string; status?: string }[];
  classes?: string[];
  notify: (msg: string) => void;
  review: (id: string) => void;
}) {
  const teacher = user.role === 'Teacher';
  const student = academic.students[0];
  const [selectedClass, setSelectedClass] = useState('All classes');
  const [plannerState, setPlannerState] = useState<PlannerState | null>(null);
  const [generatingPlan, setGeneratingPlan] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/planner')
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        if (active && data) setPlannerState(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user.id]);

  async function quickGeneratePlan() {
    if (generatingPlan) return;
    setGeneratingPlan(true);
    try {
      const res = await fetch('/api/planner/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ instruction: '', referenceDate: getIsoDate(0) })
      });
      if (!res.ok) throw new Error('Could not generate AI plan.');
      const next = (await res.json()) as PlannerState;
      setPlannerState(next);
      notify(
        next.meta.engine === 'fallback'
          ? 'Smart schedule built from your live deadlines and metrics.'
          : `AI schedule generated via ${next.meta.engine} (${next.meta.model}).`
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not build AI plan.');
    } finally {
      setGeneratingPlan(false);
    }
  }

  const normClass = (v?: string) => (v || 'CS2A').replace(/\s+/g, '').toUpperCase();
  const classOptions = (() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const raw of [...classes, ...academic.students.map(s => s.className || 'CS2A')]) {
      const clean = (raw || '').trim();
      if (!clean) continue;
      const key = normClass(clean);
      if (!seen.has(key)) {
        seen.add(key);
        list.push(clean);
      }
    }
    return ['All classes', ...list];
  })();
  const filteredStudents =
    !teacher || selectedClass === 'All classes'
      ? academic.students
      : academic.students.filter(s => normClass(s.className) === normClass(selectedClass));

  const earned = filteredStudents.reduce((sum, s) => sum + s.totalEarned, 0);
  const possible = filteredStudents.reduce((sum, s) => sum + s.totalPossible, 0);
  const classAvg = possible ? `${((earned / possible) * 100).toFixed(1)}%` : '—';
  const attended = filteredStudents.reduce((sum, s) => sum + s.attended, 0);
  const held = filteredStudents.reduce((sum, s) => sum + s.held, 0);
  const classAtt = held ? `${((attended / held) * 100).toFixed(1)}%` : '—';

  const pendingScores = (
    !teacher || selectedClass === 'All classes'
      ? assessments
      : assessments.filter(a => normClass(a.className) === normClass(selectedClass))
  ).filter(a => !a.published).length;
  const alerts = filteredStudents.filter(row => row.subjects.some(sub => sub.attendancePercent < 75)).length;

  const pendingJoinCount = teacher
    ? (courses as TeacherCourse[]).reduce((sum, c) => sum + (c.pendingCount ?? 0), 0)
    : 0;
  const approvedCourseCount = !teacher
    ? (courses as StudentCourse[]).filter(c => c.status === 'approved').length
    : 0;
  const activeSubjectCount =
    approvedCourseCount > 0
      ? approvedCourseCount
      : student?.subjects.filter(s => s.held > 0 || s.maximum > 0).length ?? 0;

  const lockedPapers = papers.filter(p => p.type === 'Recent test' && (!p.completed || !p.released));

  const metrics = teacher
    ? [
        {
          label: 'Class assessment average',
          value: classAvg,
          note: `Calculated across ${filteredStudents.length} student records`,
          icon: 'ChartNoAxesCombined1',
          tone: 'muted'
        },
        {
          label: 'Overall class attendance',
          value: classAtt,
          note: 'Recorded attendance sessions',
          icon: 'CalendarCheck',
          tone: 'muted'
        },
        {
          label: 'Pending assessments',
          value: String(pendingScores).padStart(2, '0'),
          note: 'Assessments awaiting publication',
          icon: 'Clock',
          tone: pendingScores ? 'amber-text' : 'muted'
        },
        {
          label: 'Students needing support',
          value: String(alerts).padStart(2, '0'),
          note: 'Attendance below 75% threshold',
          icon: 'Clock',
          tone: alerts ? 'amber-text' : 'muted'
        }
      ]
    : [
        {
          label: 'Semester attendance',
          value: student && student.held > 0 ? `${student.attendancePercent.toFixed(1)}%` : '—',
          note:
            student && student.held > 0
              ? student.attendancePercent >= 75
                ? 'Above 75% examination threshold'
                : 'Below 75% — check recovery plan'
              : 'No attendance sessions recorded yet',
          icon: 'CalendarCheck',
          tone: student && student.held > 0 && student.attendancePercent < 75 ? 'amber-text' : 'muted'
        },
        {
          label: 'Semester grade average',
          value: student?.semesterAverage ? `${student.semesterAverage.toFixed(1)}%` : '—',
          note: student?.semesterAverage ? 'From published teacher assessments' : 'No published scores yet',
          icon: 'ChartNoAxesCombined1',
          tone: 'muted'
        },
        {
          label: 'Credits in progress',
          value: String(activeSubjectCount * 4),
          note: `${activeSubjectCount} enrolled subject${activeSubjectCount === 1 ? '' : 's'}`,
          icon: 'BookOpen',
          tone: 'muted'
        },
        {
          label: 'Upcoming deadlines',
          value: String(deadlines.filter(d => d.status !== 'Completed').length).padStart(2, '0'),
          note: 'Keep steady momentum',
          icon: 'CircleCheck',
          tone: 'muted'
        }
      ];

  const upcoming = deadlines.filter(d => d.status !== 'Completed').slice(0, 3);
  const plannerBlocks = (plannerState?.blocks ?? []).filter(b => b.status !== 'skipped').slice(0, 3);

  const teacherActions: [string, string, string][] = [
    [
      pendingJoinCount > 0
        ? `Approve ${pendingJoinCount} pending class request${pendingJoinCount === 1 ? '' : 's'}`
        : 'Class join codes & enrollments',
      pendingJoinCount > 0
        ? 'Students waiting to join your subjects'
        : `${courses.length} active class section${courses.length === 1 ? '' : 's'}`,
      'Class Join Codes'
    ],
    [
      pendingScores > 0 ? `Publish ${pendingScores} pending assessment${pendingScores === 1 ? '' : 's'}` : 'Review assessment scores',
      'Your assigned subjects · Database records',
      'Student Marks Entry'
    ],
    [
      lockedPapers.length > 0
        ? `Release ${lockedPapers[0].subject} · ${lockedPapers[0].title}`
        : 'Question paper library up to date',
      lockedPapers.length > 0
        ? `${lockedPapers.length} test paper${lockedPapers.length === 1 ? '' : 's'} currently locked`
        : 'All completed test papers released',
      'Question Paper Uploads'
    ],
    [
      `Check in with ${alerts} student${alerts === 1 ? '' : 's'}`,
      alerts > 0 ? 'Attendance below 75% in at least one subject' : 'All students above 75% threshold',
      'Class Overview'
    ]
  ];

  return (
    <div className="space-y-6">
      <Heading
        eyebrow="YOUR DASHBOARD"
        title={`Welcome back, ${user.name.split(' ')[0]}.`}
        subtitle="Here is where you stand today across classes, deadlines, and progress."
        action={
          teacher ? (
            <Select label="Class section" value={selectedClass} onChange={setSelectedClass} options={classOptions} />
          ) : undefined
        }
      />

      <Metrics items={metrics} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          <Panel
            title={teacher ? 'Priority actions' : 'Upcoming deadlines'}
            subtitle={teacher ? 'Actions requiring your review' : 'Stay ahead of due dates'}
            action={
              <button
                className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                onClick={() => navigate(teacher ? 'Deadlines Manager' : 'Deadlines')}
              >
                View all →
              </button>
            }
          >
            {teacher ? (
              <div className="space-y-3">
                {teacherActions.map(([title, subtitle, dest]) => (
                  <div
                    key={title}
                    className="flex items-center justify-between p-3.5 rounded-xl border border-slate-100 dark:border-white/10 bg-slate-50/50 dark:bg-white/5"
                  >
                    <div>
                      <strong className="block text-xs font-semibold text-slate-900 dark:text-white">{title}</strong>
                      <small className="block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</small>
                    </div>
                    <button
                      onClick={() => navigate(dest)}
                      className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
                    >
                      <span>Action</span>
                      <ArrowRight size={12} />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-3">
                {upcoming.length === 0 ? (
                  <p className="text-xs text-slate-400 dark:text-slate-500 py-4 text-center">
                    No open deadlines right now. Add a personal goal or join a class to sync assignments.
                  </p>
                ) : (
                  upcoming.map(d => (
                    <div
                      key={d.id}
                      className="flex items-center justify-between p-3.5 rounded-xl border border-slate-100 dark:border-white/10 bg-slate-50/50 dark:bg-white/5"
                    >
                      <div className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={d.status === 'Completed'}
                          onChange={() =>
                            setDeadlines(
                              deadlines.map(x => (x.id === d.id ? { ...x, status: 'Completed' } : x))
                            )
                          }
                        />
                        <div>
                          <strong className="block text-xs font-semibold text-slate-900 dark:text-white">{d.title}</strong>
                          <small className="block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {d.subject} · {d.origin}
                          </small>
                        </div>
                      </div>
                      <Badge tone={d.origin === 'Personal' ? 'blue' : 'purple'}>{d.date}</Badge>
                    </div>
                  ))
                )}
              </div>
            )}
          </Panel>

          <Panel
            title={teacher ? 'Class academic distribution' : 'Your performance curve'}
            subtitle={teacher ? 'Calculated assessment averages' : 'Assessment trends over time'}
          >
            <AcademicChart students={filteredStudents} />
          </Panel>
        </div>

        {/* Right Column (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          <Panel
            title={teacher ? 'AI Workload & Focus Plan' : 'AI Study Plan Preview'}
            subtitle={
              plannerBlocks.length > 0
                ? plannerState?.meta.summary || `${plannerBlocks.length} prioritized blocks ready`
                : 'Auto-prioritized around your deadlines, marks, and attendance'
            }
            action={
              <button
                onClick={() => navigate(teacher ? 'Deadlines Manager' : 'Deadlines')}
                className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                Open planner →
              </button>
            }
          >
            {plannerBlocks.length > 0 ? (
              <div className="space-y-2.5">
                {plannerBlocks.map(b => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between gap-2 p-3 rounded-xl border border-slate-100 dark:border-white/10 bg-slate-50/50 dark:bg-white/5"
                  >
                    <div className="min-w-0">
                      <strong className="block text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {b.title}
                      </strong>
                      <small className="block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
                        {b.date} · {b.startTime}–{b.endTime} · {b.subject}
                      </small>
                    </div>
                    <Badge tone={b.status === 'completed' ? 'green' : 'purple'}>
                      {b.status === 'completed' ? 'Done' : b.tag}
                    </Badge>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-4 rounded-xl border border-dashed border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/40 dark:bg-indigo-950/20 text-center space-y-2">
                <Sparkles size={18} className="mx-auto text-indigo-600 dark:text-indigo-400" />
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  No AI schedule generated yet
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Build a 5-day prioritized plan directly from your live academic state.
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-4">
              <Magnet padding={6} magnetStrength={2}>
                <button
                  type="button"
                  disabled={generatingPlan}
                  onClick={() => void quickGeneratePlan()}
                  className="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-semibold shadow-xs transition-colors flex items-center justify-center gap-1.5"
                >
                  <Sparkles size={13} />
                  <span>{generatingPlan ? 'Building…' : plannerBlocks.length ? 'Refresh AI Plan' : 'Generate AI Plan'}</span>
                </button>
              </Magnet>
              <button
                type="button"
                onClick={() => navigate(teacher ? 'Attendance Tracker' : 'My Classes')}
                className="w-full py-2 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5 text-slate-700 dark:text-slate-300 text-xs font-semibold transition-colors flex items-center justify-center gap-1.5"
              >
                <BookOpen size={13} />
                <span>{teacher ? 'Take attendance' : 'Manage Classes'}</span>
              </button>
            </div>
          </Panel>

          <Panel
            title="Today's schedule"
            subtitle={`${new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' })} · Courses & sessions`}
            action={
              <span className="text-xs font-mono text-slate-400 dark:text-slate-500">
                {teacher
                  ? (selectedClass === 'All classes' ? `${Math.max(1, classOptions.length - 1)} classes` : selectedClass)
                  : (student?.className && !student.className.startsWith('unassigned-') ? student.className : 'Unassigned')}
              </span>
            }
          >
            <div className="space-y-3 mt-1">
              {(() => {
                const todayIso = getIsoDate(0);
                const todaySessions = attendanceSessions
                  .filter(s => s.date === todayIso && s.status !== 'cancelled')
                  .filter(s => !teacher || selectedClass === 'All classes' || normClass(s.className) === normClass(selectedClass));

                if (todaySessions.length > 0) {
                  return todaySessions.slice(0, 4).map((s, idx) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between p-3 rounded-xl border border-slate-100 dark:border-white/10 bg-slate-50/50 dark:bg-white/5"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="text-xs font-mono font-bold text-indigo-600 dark:text-indigo-400 shrink-0">
                          {s.slot.split('·')[0]?.trim() || 'Today'}
                        </span>
                        <div className="min-w-0">
                          <strong className="block text-xs font-semibold text-slate-900 dark:text-white truncate">{s.subject}</strong>
                          <small className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {s.slot.split('·')[1]?.trim() || 'Session'} · {s.className || 'Class'}
                          </small>
                        </div>
                      </div>
                      {idx === 0 && <Badge tone="purple">Recorded today</Badge>}
                    </div>
                  ));
                }

                const activeCourses = courses
                  .filter(c => (!('enrollmentStatus' in c) || c.enrollmentStatus === 'approved'))
                  .filter(c => !teacher || selectedClass === 'All classes' || normClass(c.className) === normClass(selectedClass));

                if (activeCourses.length > 0) {
                  return activeCourses.slice(0, 4).map((c, idx) => (
                    <div
                      key={'id' in c ? c.id : c.courseId}
                      className="flex items-center justify-between p-3 rounded-xl border border-slate-100 dark:border-white/10 bg-slate-50/50 dark:bg-white/5"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="text-xs font-mono font-bold text-indigo-600 dark:text-indigo-400 shrink-0">
                          {c.className}
                        </span>
                        <div className="min-w-0">
                          <strong className="block text-xs font-semibold text-slate-900 dark:text-white truncate">{c.subject}</strong>
                          <small className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {'teacherName' in c ? `Faculty: ${c.teacherName}` : `${c.enrolledCount} enrolled`}
                          </small>
                        </div>
                      </div>
                      {idx === 0 && <Badge tone="blue">Active course</Badge>}
                    </div>
                  ));
                }

                return (
                  <p className="text-xs text-slate-400 dark:text-slate-500 py-4 text-center">
                    {teacher
                      ? 'No classes or attendance sessions recorded for today yet.'
                      : 'Join a class in My Classes to see your active courses here.'}
                  </p>
                );
              })()}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}

function Profile({
  user,
  institute,
  onUpdated,
  notify
}: {
  user: Account;
  institute: InstituteInfo | null;
  onUpdated: () => void;
  notify: (msg: string) => void;
}) {
  const [rollNo, setRollNo] = useState(user.rollNo || user.id);
  const [saving, setSaving] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [joiningInst, setJoiningInst] = useState(false);
  const [instName, setInstName] = useState('');
  const [instCode, setInstCode] = useState('');
  const [instDomain, setInstDomain] = useState('');
  const [creatingInst, setCreatingInst] = useState(false);
  const [teacherCode, setTeacherCode] = useState(institute?.teacherJoinCode || '');

  useEffect(() => {
    setRollNo(user.rollNo || user.id);
  }, [user.rollNo, user.id]);

  useEffect(() => {
    setTeacherCode(institute?.teacherJoinCode || '');
  }, [institute?.teacherJoinCode]);

  async function saveRoll(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const res = await updateStudentRollNo(user.id, rollNo);
      setRollNo(res.rollNo);
      notify(`Roll number updated to ${res.rollNo}.`);
      onUpdated();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update roll number.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <Heading
        eyebrow="YOUR PROFILE"
        title="Your academic identity."
        subtitle="Your signed-in account details and institution profile."
      />

      <Panel title="Account information">
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Full name</label>
            <input readOnly value={user.name} className="w-full text-xs bg-slate-50 dark:bg-white/5" />
          </div>

          {user.role === 'Student' && (
            <form onSubmit={saveRoll} className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                University Roll Number
              </label>
              <div className="flex items-center gap-2">
                <input
                  value={rollNo}
                  onChange={e => setRollNo(e.target.value.toUpperCase())}
                  maxLength={30}
                  placeholder="e.g. CS2409"
                  className="flex-1 text-xs font-mono uppercase"
                />
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold disabled:opacity-50 transition-colors"
                >
                  {saving ? 'Saving…' : 'Save roll no'}
                </button>
              </div>
              <small className="block text-[11px] text-slate-400 dark:text-slate-500">
                Shown in your teacher’s attendance tracker, marks entry, and class overview.
              </small>
            </form>
          )}

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Account ID</label>
            <input readOnly value={user.id} className="w-full text-xs bg-slate-50 dark:bg-white/5 font-mono" />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Role</label>
            <input readOnly value={user.role} className="w-full text-xs bg-slate-50 dark:bg-white/5" />
          </div>
        </div>
      </Panel>

      <Panel
        title="Institute & Organization"
        subtitle="Scope your classes, teachers, students, and peer chat to a specific campus (e.g. RVCE, IITB)."
        action={<Badge tone="purple">{institute?.code || 'SCHOLAR'}</Badge>}
      >
        <div className="space-y-5">
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0c111d] border border-slate-200/70 dark:border-white/10 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div>
                <strong className="block text-xs font-bold text-slate-900 dark:text-white">
                  {institute?.name || 'Scholarly Campus'}
                </strong>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Code: <strong className="font-mono">{institute?.code || 'SCHOLAR'}</strong>
                  {institute?.emailDomain ? ` · Auto-domain: @${institute.emailDomain}` : ''}
                </span>
              </div>
              <Badge tone="green">Active institute</Badge>
            </div>

            {user.role === 'Teacher' && teacherCode && (
              <div className="pt-2 border-t border-slate-200/60 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] text-slate-600 dark:text-slate-300">
                  Faculty Invite Code:{' '}
                  <strong className="font-mono text-indigo-600 dark:text-indigo-400 select-all">{teacherCode}</strong>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(teacherCode).catch(() => {});
                      notify(`Faculty code ${teacherCode} copied!`);
                    }}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-white/10 text-[11px] font-semibold"
                  >
                    Copy
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const res = await regenerateInstituteTeacherCode();
                        setTeacherCode(res.teacherJoinCode);
                        notify(`New faculty invite code: ${res.teacherJoinCode}`);
                      } catch (err) {
                        notify(err instanceof Error ? err.message : 'Could not regenerate faculty code.');
                      }
                    }}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/10 text-[11px] font-medium"
                  >
                    Regenerate
                  </button>
                </div>
              </div>
            )}
          </div>

          <form
            onSubmit={async e => {
              e.preventDefault();
              if (!joinCode.trim() || joiningInst) return;
              setJoiningInst(true);
              try {
                const res = await joinInstituteByCode(joinCode.trim());
                setJoinCode('');
                notify(`Switched to ${res.institute.name} (${res.institute.code}) as ${res.role}.`);
                onUpdated();
              } catch (err) {
                notify(err instanceof Error ? err.message : 'Could not join institute.');
              } finally {
                setJoiningInst(false);
              }
            }}
            className="space-y-1.5"
          >
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Switch or Join an Institute (Campus Code or Faculty Code)
            </label>
            <div className="flex items-center gap-2">
              <input
                value={joinCode}
                onChange={e => setJoinCode(e.target.value.toUpperCase())}
                placeholder="e.g. RVCE or RVCE-FAC-1A2B"
                maxLength={40}
                className="flex-1 text-xs font-mono uppercase"
              />
              <button
                type="submit"
                disabled={joiningInst || !joinCode.trim()}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold"
              >
                {joiningInst ? 'Joining…' : 'Join institute'}
              </button>
            </div>
          </form>

          {user.role === 'Teacher' && (
            <form
              onSubmit={async e => {
                e.preventDefault();
                if (!instName.trim() || !instCode.trim() || creatingInst) return;
                setCreatingInst(true);
                try {
                  const created = await createInstitute({
                    name: instName.trim(),
                    code: instCode.trim().toUpperCase(),
                    emailDomain: instDomain.trim()
                  });
                  setInstName('');
                  setInstCode('');
                  setInstDomain('');
                  notify(`Created institute "${created.name}" (${created.code})! Faculty code: ${created.teacherJoinCode}`);
                  onUpdated();
                } catch (err) {
                  notify(err instanceof Error ? err.message : 'Could not create institute.');
                } finally {
                  setCreatingInst(false);
                }
              }}
              className="space-y-3 pt-3 border-t border-slate-100 dark:border-white/10"
            >
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">Register a New Institute</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  value={instName}
                  onChange={e => setInstName(e.target.value)}
                  placeholder="Institute Name (e.g. RVCE)"
                  maxLength={80}
                  className="sm:col-span-2 text-xs"
                  required
                />
                <input
                  value={instCode}
                  onChange={e => setInstCode(e.target.value.toUpperCase())}
                  placeholder="Code (e.g. RVCE)"
                  maxLength={16}
                  className="text-xs font-mono uppercase"
                  required
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <input
                  value={instDomain}
                  onChange={e => setInstDomain(e.target.value)}
                  placeholder="Optional email domain (e.g. rvce.edu.in)"
                  maxLength={80}
                  className="flex-1 min-w-[200px] text-xs"
                />
                <button
                  type="submit"
                  disabled={creatingInst}
                  className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-indigo-600 hover:opacity-90 disabled:opacity-50 text-white text-xs font-semibold"
                >
                  {creatingInst ? 'Creating…' : 'Create institute'}
                </button>
              </div>
            </form>
          )}
        </div>
      </Panel>
    </div>
  );
}
