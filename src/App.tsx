import { useEffect, useRef, useState } from 'react';
import { useBackendWorkspace } from './backend';
import { downloadText, initialDeadlines, initialPapers, subjects } from './data';
import { gradeFor, type AcademicSnapshot, type Assessment } from './academic-data';
import ShinyText from './components/react-bits/ShinyText';
import {
  Badge,
  Heading,
  Icon,
  Metrics,
  Panel,
  Select,
  useStored,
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

const studentNav = ['Dashboard', 'Deadlines', 'My Classes', 'Study Materials', 'Question Papers', 'Marks', 'Attendance', 'Profile'];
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
const navIcons = ['LayoutDashboard', 'CalendarClock', 'BookOpen', 'Files', 'Files', 'ChartNoAxesCombined', 'CalendarCheck', 'UserRound'];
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

  const [papers, setPapers] = useStored('papers', initialPapers);
  const [toast, setToast] = useState('');
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [notice, setNotice] = useState(false);
  const [reviewId, setReviewId] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const nav = role === 'Student' ? studentNav : teacherNav;
  const notify = (message: string) => setToast(message);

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
        ? ['Student', 'Student ID', 'Subject', 'Test 1', 'Test 2', 'Course', 'Published Total', 'Grade']
        : ['Student', 'Student ID', 'Subject', 'Attended', 'Held', 'Attendance %', 'Status']
    ];
    for (const student of backend.workspace?.academics.students ?? []) {
      for (const row of student.subjects) {
        rows.push(
          kind === 'marks'
            ? [
                student.name,
                student.id,
                row.subject,
                ...row.scores,
                row.total,
                row.grade
              ]
            : [
                student.name,
                student.id,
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
          }))
      ].slice(0, 5);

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
              href="#Student/Dashboard"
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
                <span className="text-[11px] text-slate-400 dark:text-slate-500">Signed in</span>
              </div>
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
                <small className="block text-[11px] text-slate-400 dark:text-slate-500 truncate">{user.id}</small>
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
              <div className="relative w-full max-w-xs">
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
                        <span className="font-semibold text-slate-900 dark:text-white">{res.title}</span>
                        <span className="text-[10px] text-slate-400 uppercase font-mono">{res.kind}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <ThemeToggle />

              <button
                className="relative p-2 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#101625] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-white/5 shadow-2xs"
                onClick={() => setNotice(!notice)}
                aria-label="View notifications"
              >
                <Bell size={15} />
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-indigo-600" />
              </button>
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
                    classes={backend.workspace.classes ?? ['CS 2A']}
                    review={(id: string) => {
                      setReviewId(id);
                      navigate(role === 'Student' ? 'Question Papers' : 'Question Paper Uploads');
                    }}
                  />
                )}

                {page === 'Deadlines' && (
                  <Deadlines deadlines={deadlines} setDeadlines={setStudentDeadlines} notify={notify} />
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
                  <PaperLibrary papers={papers} review={id => setReviewId(id)} notify={notify} />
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
                  />
                )}

                {page === 'Profile' && <Profile user={user} />}

                {page === 'Class Overview' && (
                  <ClassOverview
                    resources={backend.academic}
                    exportReport={() => exportReport('marks')}
                    classes={backend.workspace.classes}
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
  classes = ['CS 2A'],
  review
}: {
  user: Account;
  navigate: (page: string) => void;
  academic: AcademicSnapshot;
  assessments: Assessment[];
  deadlines: typeof initialDeadlines;
  setDeadlines: (d: typeof initialDeadlines) => void;
  papers: typeof initialPapers;
  classes?: string[];
  review: (id: string) => void;
}) {
  const teacher = user.role === 'Teacher';
  const student = academic.students[0];
  const [selectedClass, setSelectedClass] = useState('All classes');

  const classOptions = [
    'All classes',
    ...Array.from(new Set([...classes, ...academic.students.map(s => s.className || 'CS2A')].filter(Boolean)))
  ];
  const filteredStudents =
    !teacher || selectedClass === 'All classes'
      ? academic.students
      : academic.students.filter(s => (s.className || 'CS2A') === selectedClass);

  const earned = filteredStudents.reduce((sum, s) => sum + s.totalEarned, 0);
  const possible = filteredStudents.reduce((sum, s) => sum + s.totalPossible, 0);
  const classAvg = possible ? `${((earned / possible) * 100).toFixed(1)}%` : '—';
  const attended = filteredStudents.reduce((sum, s) => sum + s.attended, 0);
  const held = filteredStudents.reduce((sum, s) => sum + s.held, 0);
  const classAtt = held ? `${((attended / held) * 100).toFixed(1)}%` : '—';

  const pendingScores = (
    !teacher || selectedClass === 'All classes'
      ? assessments
      : assessments.filter(a => (a.className || 'CS2A') === selectedClass)
  ).filter(a => !a.published).length;
  const alerts = filteredStudents.filter(row => row.subjects.some(sub => sub.attendancePercent < 75)).length;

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
          tone: 'amber-text'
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
          value: student ? `${student.attendancePercent.toFixed(1)}%` : '88.3%',
          note: 'Above 75% examination threshold',
          icon: 'CalendarCheck',
          tone: 'muted'
        },
        {
          label: 'Semester grade average',
          value: student?.semesterAverage ? `${student.semesterAverage.toFixed(1)}%` : '82.0%',
          note: 'From published teacher assessments',
          icon: 'ChartNoAxesCombined1',
          tone: 'muted'
        },
        {
          label: 'Credits in progress',
          value: '20',
          note: '5 enrolled subjects in Semester 4',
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
                {[
                  ['Class join codes & student requests', 'Manage join codes and approve pending student requests', 'Class Join Codes'],
                  ['Review assessment scores', 'Your assigned subjects · Database records', 'Student Marks Entry'],
                  ['Release completed test paper', 'Data Structures · Unit Test 3', 'Question Paper Uploads'],
                  [`Check in with ${alerts} students`, 'Attendance below 75% in at least one subject', 'Class Overview']
                ].map(([title, subtitle, dest]) => (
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
                {upcoming.map(d => (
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
                ))}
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
            title="Today's schedule"
            subtitle={`${new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' })} · 3 sessions scheduled`}
            action={
              <span className="text-xs font-mono text-slate-400 dark:text-slate-500">
                {teacher ? (selectedClass === 'All classes' ? `${Math.max(1, classOptions.length - 1)} classes` : selectedClass) : (student?.className || 'CS 2A')}
              </span>
            }
          >
            <div className="space-y-3 mt-1">
              {[
                ['09:00 AM', 'Data Structures', 'Room B-204 · Lecture', true],
                ['11:00 AM', 'Database Systems', 'Lab C-102 · Practical', false],
                ['02:00 PM', 'Mathematics IV', 'Room A-301 · Tutorial', false]
              ].map(([time, subj, room, isNext]) => (
                <div
                  key={String(time)}
                  className="flex items-center justify-between p-3 rounded-xl border border-slate-100 dark:border-white/10 bg-slate-50/50 dark:bg-white/5"
                >
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-mono font-bold text-indigo-600 dark:text-indigo-400">{time}</span>
                    <div>
                      <strong className="block text-xs font-semibold text-slate-900 dark:text-white">{subj}</strong>
                      <small className="block text-[11px] text-slate-500 dark:text-slate-400">{room}</small>
                    </div>
                  </div>
                  {isNext && <Badge tone="purple">Up next</Badge>}
                </div>
              ))}
            </div>
            {teacher ? (
              <button
                onClick={() => navigate('Attendance Tracker')}
                className="w-full mt-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs transition-colors"
              >
                Take attendance
              </button>
            ) : (
              <button
                onClick={() => navigate('My Classes')}
                className="w-full mt-4 py-2 rounded-xl border border-indigo-200 dark:border-indigo-900/50 hover:bg-indigo-50/50 dark:hover:bg-indigo-950/30 text-indigo-600 dark:text-indigo-400 text-xs font-semibold transition-colors flex items-center justify-center gap-1.5"
              >
                <BookOpen size={13} />
                <span>Manage Enrolled Classes</span>
              </button>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}

function Profile({ user }: { user: Account }) {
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
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Account ID</label>
            <input readOnly value={user.id} className="w-full text-xs bg-slate-50 dark:bg-white/5 font-mono" />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Role</label>
            <input readOnly value={user.role} className="w-full text-xs bg-slate-50 dark:bg-white/5" />
          </div>
        </div>
        <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-6 pt-4 border-t border-slate-100 dark:border-white/5">
          Contact your college administrator to connect or update your enrolled academic records.
        </p>
      </Panel>
    </div>
  );
}
