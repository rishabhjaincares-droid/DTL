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
import {
  GraduationCap,
  CalendarDays,
  CalendarCheck2,
  CheckCircle2,
  CircleAlert,
  ArrowRight,
  BookOpen,
  ChevronsUpDown,
  CircleHelp,
  LogOut,
  Menu,
  X,
  Search,
  Bell,
  Sparkles,
  ChevronRight,
  RefreshCw
} from 'lucide-react';

type Role = 'Student' | 'Teacher';
const studentNav = ['Dashboard', 'Deadlines', 'Question Papers', 'Marks', 'Attendance', 'Profile'];
const teacherNav = ['Dashboard', 'Deadlines Manager', 'Question Paper Uploads', 'Student Marks Entry', 'Attendance Tracker', 'Class Overview'];
const navIcons = ['LayoutDashboard', 'CalendarClock', 'Files', 'ChartNoAxesCombined', 'CalendarCheck', 'UserRound'];
const teacherIcons = ['LayoutDashboard', 'CalendarClock', 'CloudUpload', 'NotebookPen', 'CalendarCheck', 'UsersRound'];

export default function App() {
  return <AuthGate>{(user, logout) => <WorkspaceApp key={user.id} user={user} logout={logout} />}</AuthGate>;
  return (
    <ThemeProvider>
      <AuthGate>{(user, logout) => <WorkspaceApp key={user.id} user={user} logout={logout} />}</AuthGate>
    </ThemeProvider>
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
    if (academicDraftDirty && next !== page && !window.confirm('Leave without saving your attendance or mark changes?')) return;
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
        ? ['Student', 'Student ID', 'Subject', 'Test 1', 'Test 2', 'Course', 'Published total', 'Published maximum', 'Grade']
        : ['Student', 'Student ID', 'Subject', 'Attended', 'Held', 'Attendance percentage']
    ];
    for (const student of backend.workspace?.academics.students ?? []) {
      for (const row of student.subjects) {
        rows.push(
          kind === 'marks'
            ? [student.name, student.id, row.subject, ...row.scores, row.total, row.maximum, row.grade]
            : [student.name, student.id, row.subject, row.attended, row.held, row.attendancePercent.toFixed(1)]
        );
      }
    }
    downloadText(
      'scholarly-' + kind + '.csv',
      rows.map(row => row.map(value => '"' + String(value ?? '').replaceAll('"', '""') + '"').join(',')).join('\n')
    );
    notify('Your database report has been downloaded.');
  };

  const results = [
    ...nav.map(title => ({ title, page: title })),
    ...(role === 'Student' ? studentDeadlines : deadlines).map(d => ({
      title: d.title,
      page: role === 'Student' ? 'Deadlines' : 'Dashboard'
    })),
    ...subjects.map(title => ({ title, page: role === 'Student' ? 'Marks' : 'Class Overview' }))
  ]
    .filter(x => x.title.toLowerCase().includes(query.toLowerCase()))
    .slice(0, 7);

  return (
    <>
    <ClickSpark sparkColor={isDark ? '#818cf8' : '#6366f1'} sparkSize={8} sparkRadius={16} sparkCount={6}>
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

      <div className="flex min-h-screen bg-slate-50 font-sans text-slate-900 antialiased">
      <div className="flex min-h-screen bg-slate-50 dark:bg-[#080c14] font-sans text-slate-900 dark:text-slate-100 antialiased transition-colors duration-250">
        {/* Sidebar */}
        <aside
          className={`fixed inset-y-0 left-0 z-40 w-64 bg-white border-r border-slate-200/80 p-6 flex flex-col justify-between transition-transform duration-300 md:translate-x-0 md:static md:h-screen md:sticky md:top-0 ${
          className={`fixed inset-y-0 left-0 z-40 w-64 bg-white dark:bg-[#0b101c] border-r border-slate-200/80 dark:border-white/10 p-6 flex flex-col justify-between transition-all duration-300 md:translate-x-0 md:static md:h-screen md:sticky md:top-0 ${
            menuOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
          }`}
        >
          <div className="space-y-6">
            <a
              href="#Student/Dashboard"
              className="flex items-center gap-2.5 text-xl font-bold tracking-tight text-slate-900 group"
              className="flex items-center gap-2.5 text-xl font-bold tracking-tight text-slate-900 dark:text-white group"
              onClick={e => {
                e.preventDefault();
                navigate('Dashboard');
              }}
            >
              <span className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shadow-xs transition-transform group-hover:scale-105">
                <GraduationCap size={18} />
              </span>
              <span>
                scholarly<span className="text-indigo-600">.</span>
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
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">YOUR WORKSPACE</p>
              <div className="flex items-center gap-2 text-xs text-slate-600">
                <span className="font-semibold text-slate-900">{role}</span>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1.5">
                YOUR WORKSPACE
              </p>
              <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                <span className="font-semibold text-slate-900 dark:text-white">{role}</span>
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500" />
                <span className="text-[11px] text-slate-400">Signed in</span>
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
                        ? 'bg-indigo-50 text-indigo-700 font-semibold shadow-xs'
                        : 'text-slate-600 hover:bg-slate-100/70 hover:text-slate-900'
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
                        className={active ? 'text-indigo-600' : 'text-slate-400'}
                        className={active ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400 dark:text-slate-500'}
                      />
                      <span>{item}</span>
                    </div>
                    {item === 'Deadlines' && studentDeadlines.filter(x => x.status !== 'Completed').length > 0 && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100/80 text-indigo-700">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100/80 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300">
                        {studentDeadlines.filter(x => x.status !== 'Completed').length}
                      </span>
                    )}
                  </a>
                );
              })}
            </nav>
          </div>

          <div className="space-y-4 pt-6 border-t border-slate-200/70">
          <div className="space-y-4 pt-6 border-t border-slate-200/70 dark:border-white/10">
            {/* Semester progress pill */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70 space-y-1.5">
              <strong className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                <BookOpen size={14} className="text-indigo-600" />
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#101625] border border-slate-200/70 dark:border-white/10 space-y-1.5">
              <strong className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                <BookOpen size={14} className="text-indigo-600 dark:text-indigo-400" />
                Semester 4
              </strong>
              <p className="text-[11px] text-slate-500">Computer Science · 2025–26</p>
              <div className="h-1.5 w-full bg-slate-200 rounded-full overflow-hidden mt-2">
                <div className="h-full bg-indigo-600 rounded-full transition-all duration-500" style={{ width: '68%' }} />
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Computer Science · 2025–26</p>
              <div className="h-1.5 w-full bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden mt-2">
                <div className="h-full bg-indigo-600 dark:bg-indigo-500 rounded-full transition-all duration-500" style={{ width: '68%' }} />
              </div>
              <small className="text-[10px] text-slate-400 block pt-0.5">Week 12 of 18</small>
              <small className="text-[10px] text-slate-400 dark:text-slate-500 block pt-0.5">Week 12 of 18</small>
            </div>

            {/* Account bar & Sign out */}
            <div className="space-y-2">
              <button
                className="w-full flex items-center gap-2 text-xs text-slate-500 hover:text-slate-800 p-1.5 rounded-lg hover:bg-slate-100/60 transition-colors"
                className="w-full flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white p-1.5 rounded-lg hover:bg-slate-100/60 dark:hover:bg-white/5 transition-colors"
                onClick={() => navigate('Help & resources')}
              >
                <CircleHelp size={15} />
                <span>Help & resources</span>
              </button>

              <button
                className="w-full flex items-center justify-between p-2 rounded-xl border border-slate-200/80 bg-white hover:bg-slate-50 transition-colors text-left"
                className="w-full flex items-center justify-between p-2 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#101625] hover:bg-slate-50 dark:hover:bg-white/5 transition-colors text-left"
                onClick={() => navigate(role === 'Student' ? 'Profile' : 'Class Overview')}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-7 h-7 rounded-full bg-indigo-50 text-indigo-700 font-bold text-xs flex items-center justify-center shrink-0">
                  <span className="w-7 h-7 rounded-full bg-indigo-50 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 font-bold text-xs flex items-center justify-center shrink-0">
                    {initials}
                  </span>
                  <div className="min-w-0 truncate">
                    <strong className="block text-xs font-semibold text-slate-900 truncate">{user.name}</strong>
                    <small className="block text-[10px] text-slate-500 truncate">
                    <strong className="block text-xs font-semibold text-slate-900 dark:text-white truncate">{user.name}</strong>
                    <small className="block text-[10px] text-slate-500 dark:text-slate-400 truncate">
                      {role === 'Student' ? user.id : 'Teacher account'}
                    </small>
                  </div>
                </div>
                <ChevronsUpDown size={14} className="text-slate-400 shrink-0" />
                <ChevronsUpDown size={14} className="text-slate-400 dark:text-slate-500 shrink-0" />
              </button>

              <button
                className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-600 hover:text-rose-600 hover:bg-rose-50 border border-slate-200/80 rounded-xl transition-all"
                className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 border border-slate-200/80 dark:border-white/10 rounded-xl transition-all"
                disabled={backend.saving || signingOut}
                onClick={() => void signOut()}
              >
                <LogOut size={13} />
                <span>{signingOut ? 'Signing out…' : 'Sign out'}</span>
              </button>
            </div>
          </div>
        </aside>

        {/* Mobile scrim */}
        {menuOpen && (
          <button
            className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-xs md:hidden"
            className="fixed inset-0 z-30 bg-slate-900/40 dark:bg-black/70 backdrop-blur-xs md:hidden"
            aria-label="Close navigation"
            onClick={() => setMenuOpen(false)}
          />
        )}

        {/* Main Workspace Column */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Topbar */}
          <header className="h-16 px-6 lg:px-8 bg-white/80 backdrop-blur-md border-b border-slate-200/80 flex items-center justify-between sticky top-0 z-20">
          <header className="h-16 px-6 lg:px-8 bg-white/80 dark:bg-[#0b101c]/80 backdrop-blur-md border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between sticky top-0 z-20 transition-colors">
            <div className="flex items-center gap-4">
              <button
                className="md:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
                className="md:hidden p-2 rounded-lg text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5"
                aria-label="Open navigation"
                onClick={() => setMenuOpen(true)}
              >
                <Menu size={18} />
              </button>
              <div className="flex items-center gap-2 text-xs text-slate-500">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="hidden sm:inline font-medium">{role} workspace</span>
                <ChevronRight size={13} className="hidden sm:inline text-slate-400" />
                <strong className="text-slate-900 font-semibold">{reviewId ? 'Question Papers' : page}</strong>
                <ChevronRight size={13} className="hidden sm:inline text-slate-400 dark:text-slate-600" />
                <strong className="text-slate-900 dark:text-white font-semibold">{reviewId ? 'Question Papers' : page}</strong>
              </div>
            </div>

            <div className="flex items-center gap-3 sm:gap-4">
              {/* Search */}
              <div className="relative">
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200/80 bg-slate-50/80 focus-within:bg-white focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/20 transition-all w-36 sm:w-60">
                  <Search size={14} className="text-slate-400 shrink-0" />
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/80 dark:bg-[#101625] focus-within:bg-white dark:focus-within:bg-[#141c2e] focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/20 transition-all w-36 sm:w-56">
                  <Search size={14} className="text-slate-400 dark:text-slate-500 shrink-0" />
                  <input
                    ref={searchRef}
                    aria-label="Search anything"
                    placeholder="Search anything..."
                    value={query}
                    onFocus={() => setSearchOpen(true)}
                    onChange={e => setQuery(e.target.value)}
                    className="w-full bg-transparent text-xs text-slate-900 placeholder:text-slate-400 outline-none border-0 p-0 shadow-none"
                    className="w-full bg-transparent text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none border-0 p-0 shadow-none"
                  />
                  <kbd className="hidden sm:inline-block text-[10px] font-mono px-1.5 py-0.5 rounded border border-slate-200 bg-white text-slate-400">
                  <kbd className="hidden sm:inline-block text-[10px] font-mono px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-400 dark:text-slate-500">
                    ⌘K
                  </kbd>
                </div>

                {searchOpen && (
                  <>
                    <button
                      className="fixed inset-0 z-40 bg-transparent cursor-default"
                      tabIndex={-1}
                      aria-label="Close search"
                      onClick={() => setSearchOpen(false)}
                    />
                    <div className="absolute right-0 top-full mt-2 w-72 sm:w-80 bg-white border border-slate-200/80 rounded-2xl shadow-xl p-2 z-50">
                    <div className="absolute right-0 top-full mt-2 w-72 sm:w-80 bg-white dark:bg-[#0b101c] border border-slate-200/80 dark:border-white/10 rounded-2xl shadow-xl p-2 z-50">
                      {results.length ? (
                        results.map((r, i) => (
                          <button
                            key={i}
                            onClick={() => navigate(r.page)}
                            className="w-full flex items-center justify-between p-2.5 rounded-xl text-xs text-slate-700 hover:bg-slate-50 hover:text-indigo-600 transition-colors text-left"
                            className="w-full flex items-center justify-between p-2.5 rounded-xl text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors text-left"
                          >
                            <span>{r.title}</span>
                            <ArrowRight size={13} className="text-slate-400" />
                          </button>
                        ))
                      ) : (
                        <p className="text-xs text-slate-400 p-3 text-center">No matching pages or deadlines.</p>
                      )}
                    </div>
                  </>
                )}
              </div>

              <span className="hidden lg:inline text-xs font-medium text-slate-500" title="Reference date for the sample semester">
              <span className="hidden lg:inline text-xs font-medium text-slate-500 dark:text-slate-400" title="Reference date for the sample semester">
                Mon, 16 Feb 2026
              </span>

              {/* Theme Toggle Button */}
              <ThemeToggle />

              {/* Notification icon */}
              <div className="relative">
                <button
                  className="p-2 rounded-xl text-slate-600 hover:bg-slate-100 transition-colors relative"
                  className="p-2 rounded-xl text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors relative"
                  aria-label="Notifications"
                  onClick={() => setNotice(!notice)}
                >
                  <Bell size={16} />
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-indigo-600" />
                </button>

                {notice && (
                  <div className="absolute right-0 top-full mt-2 w-80 bg-white border border-slate-200/80 rounded-2xl shadow-xl p-5 z-50 space-y-3">
                    <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                      <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900">Your updates</h2>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-semibold">
                  <div className="absolute right-0 top-full mt-2 w-80 bg-white dark:bg-[#0b101c] border border-slate-200/80 dark:border-white/10 rounded-2xl shadow-xl p-5 z-50 space-y-3">
                    <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-white/5">
                      <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">Your updates</h2>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 font-semibold">
                        2 new
                      </span>
                    </div>
                    <div className="space-y-2 text-xs text-slate-600">
                      <p className="p-2 rounded-xl bg-slate-50 border border-slate-100">
                    <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                      <p className="p-2 rounded-xl bg-slate-50 dark:bg-[#101625] border border-slate-100 dark:border-white/5">
                        Database normalization report is due tomorrow.
                      </p>
                      <p className="p-2 rounded-xl bg-slate-50 border border-slate-100">
                      <p className="p-2 rounded-xl bg-slate-50 dark:bg-[#101625] border border-slate-100 dark:border-white/5">
                        Data Structures · Unit Test 2 is available for review.
                      </p>
                    </div>
                    <button
                      className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 pt-1"
                      className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 pt-1"
                      onClick={() => {
                        navigate('Deadlines', 'Student');
                        setNotice(false);
                      }}
                    >
                      <span>View deadlines</span>
                      <ArrowRight size={13} />
                    </button>
                  </div>
                )}
              </div>

              <span className="w-7 h-7 rounded-full bg-indigo-100/80 text-indigo-700 font-bold text-xs flex items-center justify-center shrink-0">
              <span className="w-7 h-7 rounded-full bg-indigo-100/80 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-bold text-xs flex items-center justify-center shrink-0">
                {initials}
              </span>
            </div>
          </header>

          {/* Page Body Container */}
          <main className="max-w-7xl w-full mx-auto p-6 lg:p-8 space-y-6 flex-1" id="content" tabIndex={-1}>
            {/* Backend Sync Indicator */}
            <div
              className={`flex items-center justify-between gap-3 px-4 py-2.5 rounded-2xl text-xs border ${
                backend.error
                  ? 'bg-rose-50 border-rose-200 text-rose-700'
                  : 'bg-emerald-50/70 border-emerald-200/70 text-emerald-800'
                  ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                  : 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200/70 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
              }`}
              role={backend.error ? 'alert' : 'status'}
            >
              <div className="flex items-center gap-2">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    backend.error
                      ? 'bg-rose-500'
                      : backend.saving || backend.loading
                      ? 'bg-amber-500 animate-pulse'
                      : 'bg-emerald-500 animate-pulse'
                  }`}
                />
                <span className="font-medium">
                  {backend.error
                    ? backend.error
                    : backend.loading
                    ? 'Connecting to your workspace…'
                    : backend.saving
                    ? 'Saving changes…'
                    : 'Workspace synced to the database · Authenticated'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {backend.error && backend.ready && !backend.conflict && (
                  <button
                    onClick={backend.retry}
                    className="px-2.5 py-1 rounded-lg bg-white border border-rose-300 text-rose-700 font-medium hover:bg-rose-50"
                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-rose-300 text-rose-700 dark:text-rose-400 font-medium hover:bg-rose-50 dark:hover:bg-slate-800"
                  >
                    Retry saving
                  </button>
                )}
                {!backend.saving && (
                  <button
                    onClick={backend.reload}
                    className="px-2.5 py-1 rounded-lg bg-white border border-emerald-300 text-emerald-800 font-medium hover:bg-emerald-50 flex items-center gap-1"
                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300 font-medium hover:bg-emerald-50 dark:hover:bg-slate-800 flex items-center gap-1"
                  >
                    <RefreshCw size={11} />
                    <span>{backend.error ? 'Reload server data' : 'Refresh'}</span>
                  </button>
                )}
              </div>
            </div>

            {!backend.ready ? (
              <Panel title={backend.loading ? 'Loading workspace…' : 'Backend unavailable'}>
                <p className="text-sm text-slate-500">
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {backend.loading
                    ? 'Loading your deadlines, assessments and academic records.'
                    : 'Start the API with npm run dev:api, then select Reload server data.'}
                </p>
              </Panel>
            ) : (
              <fieldset className="space-y-6 border-0 p-0 m-0 min-w-0" disabled={!!backend.error}>
                {page === 'Dashboard' &&
                  (user.id.startsWith('student-') ? (
                    <>
                      <Heading
                        eyebrow="YOUR STUDENT WORKSPACE"
                        title={'Welcome, ' + user.name.split(' ')[0] + '.'}
                        subtitle="A fresh start for your academic life."
                      />
                      <Panel title="Your workspace is ready">
                        <p className="text-sm text-slate-600 mb-4 leading-relaxed">
                        <p className="text-sm text-slate-600 dark:text-slate-400 mb-4 leading-relaxed">
                          You can start organizing personal deadlines now. Your marks and attendance will appear when your
                          college connects your enrolled student records.
                        </p>
                        <button className="primary" onClick={() => navigate('Deadlines')}>
                          Organize my deadlines →
                        </button>
                        <Magnet padding={10} magnetStrength={2}>
                          <button className="primary" onClick={() => navigate('Deadlines')}>
                            Organize my deadlines →
                          </button>
                        </Magnet>
                      </Panel>
                    </>
                  ) : (
                    <Dashboard
                      displayName={user.name}
                      teacher={role === 'Teacher'}
                      deadlines={studentDeadlines}
                      setDeadlines={setStudentDeadlines}
                      navigate={navigate}
                      academic={backend.academic!.data}
                      assessments={backend.academic!.assessments}
                      availablePapers={papers.filter(paper => paper.released && paper.completed).length}
                    />
                  ))}

                {role === 'Student' && page === 'Deadlines' && (
                  <Deadlines deadlines={studentDeadlines} setDeadlines={setStudentDeadlines} notify={notify} />
                )}

                {role === 'Student' &&
                  page === 'Question Papers' &&
                  (reviewId ? (
                    <PaperReview paper={papers.find(p => p.id === reviewId)!} back={() => setReviewId(null)} notify={notify} />
                  ) : (
                    <PaperLibrary papers={papers} review={setReviewId} notify={notify} />
                  ))}

                {role === 'Student' && page === 'Marks' && (
                  <StudentMarks student={backend.academic!.data.students[0]} exportReport={() => exportReport('marks')} />
                )}

                {role === 'Student' && page === 'Attendance' && (
                  <StudentAttendance
                    student={backend.academic!.data.students[0]}
                    exportReport={() => exportReport('attendance')}
                  />
                )}

                {role === 'Teacher' && page === 'Question Paper Uploads' && (
                  <PaperUpload papers={papers} setPapers={setPapers} notify={notify} />
                )}

                {role === 'Teacher' && page === 'Attendance Tracker' && (
                  <AttendanceTracker
                    resources={backend.academic!}
                    saving={backend.saving}
                    notify={notify}
                    onDirtyChange={setAcademicDraftDirty}
                  />
                )}

                {role === 'Teacher' && page === 'Class Overview' && (
                  <ClassOverview resources={backend.academic!} exportReport={() => exportReport('marks')} />
                )}

                {role === 'Teacher' && page === 'Deadlines Manager' && (
                  <TeacherDeadlines resources={backend.teacher!} flush={backend.flush} notify={notify} />
                )}

                {role === 'Teacher' && page === 'Student Marks Entry' && (
                  <MarksEntry
                    resources={backend.academic!}
                    saving={backend.saving}
                    notify={notify}
                    onDirtyChange={setAcademicDraftDirty}
                  />
                )}

                {page === 'Profile' && <Profile user={user} />}

                {page === 'Help & resources' && (
                  <>
                    <Heading
                      eyebrow="HELP & RESOURCES"
                      title="A little help goes a long way."
                      subtitle="Explore your academic workspace."
                    />
                    <Panel title="Using Scholarly">
                      <div className="space-y-3 text-sm text-slate-600 leading-relaxed">
                      <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        <p>
                          Your account opens the workspace assigned to you. Track deadlines, review papers, and explore your
                          marks and attendance.
                        </p>
                        <p>
                          This is a local demonstration using the sample semester from Figma. Deadlines, assignments, teaching
                          tasks, drafts, attendance sessions and marks are saved by the local API. Email and password sign-in
                          protects your workspace. Teachers join through administrator-issued invitations.
                        </p>
                        <p>
                          Teacher marks entry is a functional editor; sample archive PDFs have no source document attached;
                          upload a PDF from the teacher workspace to try viewing and downloading.
                        </p>
                      </div>
                    </Panel>
                  </>
                )}
              </fieldset>
            )}
          </main>

          <footer className="text-center py-4 text-xs text-slate-400 border-t border-slate-200/60 mt-auto">
          <footer className="text-center py-4 text-xs text-slate-400 dark:text-slate-600 border-t border-slate-200/60 dark:border-white/5 mt-auto">
            Academic records and deadlines in SQLite · Powered by Tailwind CSS & React Bits
          </footer>
        </div>
      </div>

      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 px-5 py-3 rounded-2xl bg-slate-900 text-white text-xs shadow-2xl animate-in fade-in slide-in-from-bottom-4">
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 px-5 py-3 rounded-2xl bg-slate-900 dark:bg-slate-800 text-white text-xs shadow-2xl border border-white/10 animate-in fade-in slide-in-from-bottom-4">
          <CheckCircle2 size={16} className="text-emerald-400" />
          <span>{toast}</span>
          <button onClick={() => setToast('')} aria-label="Dismiss notification" className="ml-2 text-slate-400 hover:text-white">
            <X size={14} />
          </button>
        </div>
      )}
    </>
    </ClickSpark>
  );
}

function Dashboard({
  displayName,
  teacher,
  deadlines,
  setDeadlines,
  navigate,
  academic,
  assessments,
  availablePapers
}: {
  displayName: string;
  teacher: boolean;
  deadlines: typeof initialDeadlines;
  setDeadlines: (d: typeof initialDeadlines) => void;
  navigate: (page: string) => void;
  academic: AcademicSnapshot;
  assessments: Assessment[];
  availablePapers: number;
}) {
  const { isDark } = useTheme();
  const student = academic.students[0];
  const totalHeld = academic.students.reduce((sum, row) => sum + row.held, 0);
  const totalAttended = academic.students.reduce((sum, row) => sum + row.attended, 0);
  const totalMarks = academic.students.reduce((sum, row) => sum + row.totalEarned, 0);
  const maxMarks = academic.students.reduce((sum, row) => sum + row.totalPossible, 0);
  const classAverage = maxMarks ? ((totalMarks / maxMarks) * 100).toFixed(1) + '%' : '—';
  const classAttendance = totalHeld ? ((totalAttended / totalHeld) * 100).toFixed(1) + '%' : '—';
  const alerts = academic.students.filter(row => row.subjects.some(subject => subject.attendancePercent < 75)).length;
  const pendingScores = assessments
    .flatMap(assessment => Object.values(assessment.scores))
    .filter(score => score === null).length;

  const [day, setDay] = useState(0);
  const upcoming = deadlines
    .filter(d => d.status !== 'Completed')
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 3);

  return (
    <>
      <Heading
        eyebrow="MONDAY, FEBRUARY 16"
        title={
          teacher
            ? 'Welcome back, ' + displayName + '.'
            : 'A good day to make progress, ' + displayName.split(' ')[0] + ' 👋'
        }
        subtitle={
          teacher
            ? 'A clear view of your classes, your students and what needs you next.'
            : 'Here’s your academic week at a glance. You’ve got this.'
        }
        action={
          teacher ? (
            <span className="px-3 py-1.5 rounded-xl bg-white border border-slate-200/80 text-xs font-semibold text-slate-700 shadow-2xs">
            <span className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#101625] border border-slate-200/80 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-slate-300 shadow-2xs">
              CS 2A · Semester 4
            </span>
          ) : (
            <button
              className="px-4 py-2 rounded-xl bg-white border border-slate-200/80 hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-2xs transition-all flex items-center gap-2"
              onClick={() => document.getElementById('schedule')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
            >
              <CalendarDays size={14} className="text-indigo-600" />
              <span>View my schedule</span>
            </button>
            <Magnet padding={10} magnetStrength={2}>
              <button
                className="px-4 py-2 rounded-xl bg-white dark:bg-[#101625] border border-slate-200/80 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5 text-xs font-semibold text-slate-700 dark:text-slate-300 shadow-2xs transition-all flex items-center gap-2"
                onClick={() => document.getElementById('schedule')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
              >
                <CalendarDays size={14} className="text-indigo-600 dark:text-indigo-400" />
                <span>View my schedule</span>
              </button>
            </Magnet>
          )
        }
      />

      <Metrics
        items={
          teacher
            ? [
                {
                  label: 'Students in CS 2A',
                  value: String(academic.students.length),
                  note: 'Enrolled demo roster',
                  icon: 'UserRound',
                  tone: 'muted'
                },
                {
                  label: 'Class average',
                  value: classAverage,
                  note: 'Available published scores',
                  icon: 'ChartNoAxesCombined1'
                },
                {
                  label: 'Class attendance',
                  value: classAttendance,
                  note: alerts + ' students need check-in',
                  icon: 'CalendarCheck1',
                  tone: 'amber-text'
                },
                {
                  label: 'Scores to enter',
                  value: String(pendingScores).padStart(2, '0'),
                  note: 'Your assigned subjects',
                  icon: 'Files1',
                  tone: 'muted'
                }
              ]
            : [
                {
                  label: 'Overall attendance',
                  value: student.attendancePercent.toFixed(1) + '%',
                  note: 'Calculated from class records',
                  icon: 'CalendarCheck1'
                },
                {
                  label: 'Semester average',
                  value: student.semesterAverage === null ? '—' : student.semesterAverage.toFixed(1) + '%',
                  note: 'Available published scores',
                  icon: 'ChartNoAxesCombined1'
                },
                {
                  label: 'Upcoming deadlines',
                  value: String(deadlines.filter(d => d.status !== 'Completed').length).padStart(2, '0'),
                  note: '2 due in next 48 hours',
                  icon: 'Clock3',
                  tone: 'amber-text'
                },
                {
                  label: 'Papers to practice',
                  value: String(availablePapers),
                  note: 'In local paper library',
                  icon: 'Files1',
                  tone: 'muted'
                }
              ]
        }
      />

      {/* Two-Column Responsive Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          {teacher ? (
            <Panel
              title="Class progress"
              subtitle="CS 2A · Semester 4"
              action={
                <button
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-1"
                  className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
                  onClick={() => navigate('Class Overview')}
                >
                  <span>Open class overview</span>
                  <ArrowRight size={13} />
                </button>
              }
            >
              <AcademicChart students={academic.students} />
              <div className="mt-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200/60 text-emerald-800 text-xs flex items-center gap-2">
                <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
              <div className="mt-4 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200/60 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs flex items-center gap-2">
                <CheckCircle2 size={16} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>
                  {academic.students.filter(row => (row.semesterAverage ?? 0) >= 75).length} students have a published
                  average of at least 75%.
                </span>
              </div>
            </Panel>
          ) : (
            <SpotlightCard
              theme="light"
              spotlightColor="rgba(99, 102, 241, 0.12)"
              intensity={0.35}
              className="!p-6 !rounded-2xl bg-white border border-slate-200/80 shadow-[0_2px_12px_-4px_rgba(20,25,45,0.04)]"
              theme={isDark ? 'dark' : 'light'}
              spotlightColor={isDark ? 'rgba(129, 140, 248, 0.2)' : 'rgba(99, 102, 241, 0.12)'}
              intensity={isDark ? 0.55 : 0.35}
              className="!p-6 !rounded-2xl bg-white dark:bg-[#101625] border border-slate-200/80 dark:border-white/10 shadow-[0_2px_12px_-4px_rgba(20,25,45,0.04)] dark:shadow-[0_4px_24px_-4px_rgba(0,0,0,0.5)]"
            >
              <div className="flex items-center justify-between gap-4 mb-4 pb-3 border-b border-slate-100">
              <div className="flex items-center justify-between gap-4 mb-4 pb-3 border-b border-slate-100 dark:border-white/5">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 tracking-tight">Upcoming deadlines</h2>
                  <p className="text-xs text-slate-500 mt-0.5">A little planning goes a long way.</p>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white tracking-tight">Upcoming deadlines</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">A little planning goes a long way.</p>
                </div>
                <button
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-1"
                  className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
                  onClick={() => navigate('Deadlines')}
                >
                  <span>View all</span>
                  <ArrowRight size={13} />
                </button>
              </div>

              <div className="space-y-3">
                {upcoming.map(d => (
                  <div
                    key={d.id}
                    className="flex items-center gap-3 p-3 rounded-xl hover:bg-slate-50/80 border border-transparent hover:border-slate-100 transition-all"
                    className="flex items-center gap-3 p-3 rounded-xl hover:bg-slate-50/80 dark:hover:bg-white/5 border border-transparent hover:border-slate-100 dark:hover:border-white/5 transition-all"
                  >
                    <input
                      type="checkbox"
                      aria-label={'Complete ' + d.title}
                      onChange={() => setDeadlines(deadlines.map(x => (x.id === d.id ? { ...x, status: 'Completed' } : x)))}
                    />
                    <div className="flex-1 min-w-0">
                      <strong className="block text-xs font-semibold text-slate-900 truncate">{d.title}</strong>
                      <small className="block text-[11px] text-slate-500">
                      <strong className="block text-xs font-semibold text-slate-900 dark:text-white truncate">{d.title}</strong>
                      <small className="block text-[11px] text-slate-500 dark:text-slate-400">
                        {d.subject} · {d.origin === 'Personal' ? 'Your personal goal' : 'Dr. Maya Chen'}
                      </small>
                    </div>
                    <Badge tone={d.origin === 'Personal' ? 'blue' : 'purple'}>
                      {d.origin === 'Personal' ? 'Personal' : 'Assigned'}
                    </Badge>
                    <span
                      className={`text-[11px] font-medium shrink-0 ${
                        d.id === '1' ? 'text-amber-600 font-semibold' : 'text-slate-500'
                        d.id === '1' ? 'text-amber-600 dark:text-amber-400 font-semibold' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {d.id === '1'
                        ? 'Tomorrow'
                        : new Date(d.date + 'T12:00:00').toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}
                    </span>
                  </div>
                ))}
              </div>

              <div className="mt-4 p-3 rounded-xl bg-indigo-50/70 border border-indigo-100 text-indigo-900 text-xs flex items-center gap-2">
                <CheckCircle2 size={16} className="text-indigo-600 shrink-0" />
              <div className="mt-4 p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900 text-indigo-900 dark:text-indigo-200 text-xs flex items-center gap-2">
                <CheckCircle2 size={16} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
                <span>
                  You’ve completed {deadlines.filter(d => d.status === 'Completed').length + 6} of {deadlines.length + 6}{' '}
                  deadlines this month.
                </span>
              </div>
            </SpotlightCard>
          )}

          {teacher ? (
            <Panel
              title="Your action queue"
              subtitle="A few small steps to keep your class moving."
              action={<Badge tone="purple">3 priorities</Badge>}
            >
              <div className="space-y-3">
                {[
                  [
                    pendingScores ? 'Enter ' + pendingScores + ' remaining scores' : 'Review assessment scores',
                    'Your assigned subjects · Database records',
                    'Student Marks Entry',
                    'Enter marks'
                  ],
                  [
                    'Release a completed test paper',
                    'Data Structures · Unit Test 3 · awaiting publication',
                    'Question Paper Uploads',
                    'Review paper'
                  ],
                  [
                    'Check in with ' + alerts + ' students',
                    'Attendance below 75% in at least one subject',
                    'Class Overview',
                    'View students'
                  ]
                ].map(([a, b, c, d]) => (
                  <div key={a} className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50/70 border border-slate-100">
                  <div key={a} className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50/70 dark:bg-white/5 border border-slate-100 dark:border-white/5">
                    <div>
                      <strong className="block text-xs font-semibold text-slate-900">{a}</strong>
                      <small className="block text-[11px] text-slate-500 mt-0.5">{b}</small>
                      <strong className="block text-xs font-semibold text-slate-900 dark:text-white">{a}</strong>
                      <small className="block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{b}</small>
                    </div>
                    <button
                      className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 shrink-0"
                      className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 shrink-0"
                      onClick={() => navigate(c)}
                    >
                      <span>{d}</span>
                      <ArrowRight size={13} />
                    </button>
                  </div>
                ))}
              </div>
            </Panel>
          ) : (
            <Panel
              title="Your learning curve"
              subtitle="Available published assessment scores"
              action={
                <button
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-1"
                  className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
                  onClick={() => navigate('Marks')}
                >
                  <span>View marks</span>
                  <ArrowRight size={13} />
                </button>
              }
            >
              <AcademicChart students={[student]} />
            </Panel>
          )}
        </div>

        {/* Right Column (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          <div id="schedule">
            <Panel
              title={teacher ? 'Today’s teaching schedule' : 'Your schedule'}
              subtitle={teacher ? '3 sessions · Monday, 16 Feb' : 'February 2026'}
              action={
                <div className="flex items-center gap-1">
                  <button
                    aria-label="Previous day"
                    onClick={() => setDay(Math.max(0, day - 1))}
                    className="w-7 h-7 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 flex items-center justify-center text-xs"
                    className="w-7 h-7 rounded-lg border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5 flex items-center justify-center text-xs"
                  >
                    ‹
                  </button>
                  <button
                    aria-label="Next day"
                    onClick={() => setDay(Math.min(6, day + 1))}
                    className="w-7 h-7 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 flex items-center justify-center text-xs"
                    className="w-7 h-7 rounded-lg border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5 flex items-center justify-center text-xs"
                  >
                    ›
                  </button>
                </div>
              }
            >
              {!teacher && (
                <div className="grid grid-cols-7 gap-1.5 mb-4">
                  {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
                    <button
                      key={i}
                      aria-label={'February ' + (16 + i)}
                      className={`flex flex-col items-center py-2 rounded-xl text-xs transition-all ${
                        day === i
                          ? 'bg-indigo-600 text-white font-bold shadow-xs'
                          : 'bg-slate-50 border border-slate-100 text-slate-600 hover:bg-slate-100'
                          : 'bg-slate-50 dark:bg-white/5 border border-slate-100 dark:border-white/5 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10'
                      }`}
                      onClick={() => setDay(i)}
                    >
                      <span className="text-[10px] opacity-75">{d}</span>
                      <span className="text-xs">{16 + i}</span>
                    </button>
                  ))}
                </div>
              )}

              {day < 5 ? (
                <div className="space-y-3">
                  {[
                    ['09:00', 'Data Structures', 'Room B-204 · Lecture'],
                    ['11:00', 'Database Systems', 'Lab C-102 · Practical'],
                    ['14:00', 'Mathematics IV', 'Room A-301 · Tutorial']
                  ].map(([time, subject, room], i) => (
                    <div key={time} className="flex items-center gap-3 p-2.5 rounded-xl border border-slate-100 bg-slate-50/50">
                      <time className="text-xs font-bold text-slate-700 min-w-[42px] font-mono">{time}</time>
                      <div className="flex-1 min-w-0 border-l-2 border-indigo-600 pl-3">
                        <strong className="block text-xs font-semibold text-slate-900">{subject}</strong>
                        <small className="block text-[11px] text-slate-500">{room}</small>
                    <div key={time} className="flex items-center gap-3 p-2.5 rounded-xl border border-slate-100 dark:border-white/5 bg-slate-50/50 dark:bg-white/5">
                      <time className="text-xs font-bold text-slate-700 dark:text-slate-300 min-w-[42px] font-mono">{time}</time>
                      <div className="flex-1 min-w-0 border-l-2 border-indigo-600 dark:border-indigo-400 pl-3">
                        <strong className="block text-xs font-semibold text-slate-900 dark:text-white">{subject}</strong>
                        <small className="block text-[11px] text-slate-500 dark:text-slate-400">{room}</small>
                      </div>
                      {i === 0 && <Badge tone="purple">Up next</Badge>}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8 text-xs text-slate-400">
                <div className="text-center py-8 text-xs text-slate-400 dark:text-slate-500">
                  No classes scheduled. Make some time for yourself.
                </div>
              )}

              {teacher && (
                <button
                  className="w-full mt-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-xl shadow-xs transition-all"
                  onClick={() => navigate('Attendance Tracker')}
                >
                  Take attendance
                </button>
                <Magnet padding={10} magnetStrength={2}>
                  <button
                    className="w-full mt-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-xl shadow-xs transition-all"
                    onClick={() => navigate('Attendance Tracker')}
                  >
                    Take attendance
                  </button>
                </Magnet>
              )}
            </Panel>
          </div>

          {teacher ? (
            <Panel
              title="Next common deadline"
              subtitle="Database Systems · CS 2A"
              action={<Badge tone="amber">Due tomorrow</Badge>}
            >
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">17 Feb · 11:59 PM</p>
                <h3 className="text-sm font-bold text-slate-900">Database normalization report</h3>
                <p className="text-xs text-slate-500">28 of 42 submissions</p>
                <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">17 Feb · 11:59 PM</p>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Database normalization report</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">28 of 42 submissions</p>
                <button
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 pt-2"
                  className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 pt-2"
                  onClick={() => navigate('Deadlines Manager')}
                >
                  <span>Manage deadline</span>
                  <ArrowRight size={13} />
                </button>
              </div>
            </Panel>
          ) : (
            <Panel
              title="Recent test scores"
              subtitle="Your latest results, all in one place."
              action={
                <button
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-1"
                  className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
                  onClick={() => navigate('Marks')}
                >
                  <span>See all</span>
                  <ArrowRight size={13} />
                </button>
              }
            >
              <div className="space-y-3">
                {student.subjects.slice(0, 3).map(row => (
                  <div key={row.subject} className="flex items-center gap-3 p-2.5 rounded-xl border border-slate-100 bg-slate-50/50">
                    <span className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-700 font-bold text-xs flex items-center justify-center shrink-0">
                  <div key={row.subject} className="flex items-center gap-3 p-2.5 rounded-xl border border-slate-100 dark:border-white/5 bg-slate-50/50 dark:bg-white/5">
                    <span className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 font-bold text-xs flex items-center justify-center shrink-0">
                      {row.code}
                    </span>
                    <div className="flex-1 min-w-0">
                      <strong className="block text-xs font-semibold text-slate-900 truncate">{row.subject}</strong>
                      <small className="block text-[11px] text-slate-500">
                      <strong className="block text-xs font-semibold text-slate-900 dark:text-white truncate">{row.subject}</strong>
                      <small className="block text-[11px] text-slate-500 dark:text-slate-400">
                        {row.scores[1] === null ? 'Not published' : 'Test 2 · Published score'}
                      </small>
                    </div>
                    <strong className="text-xs font-bold text-slate-900">{row.scores[1] ?? '—'} / 50</strong>
                    <strong className="text-xs font-bold text-slate-900 dark:text-white font-mono">{row.scores[1] ?? '—'} / 50</strong>
                    <Badge tone="green">{gradeFor(row.scores[1] === null ? null : (row.scores[1] / 50) * 100)}</Badge>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-indigo-600/80 font-medium mt-3">
              <p className="text-[11px] text-indigo-600/80 dark:text-indigo-400 font-medium mt-3">
                Official totals update from published teacher scores.
              </p>
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}

function Profile({ user }: { user: Account }) {
  return (
    <>
      <Heading eyebrow="YOUR PROFILE" title="Your academic identity." subtitle="Your signed-in account details." />
      <Panel title="Account information" className="max-w-2xl">
        <div className="space-y-4">
          <label className="block text-xs font-semibold text-slate-700">
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Full name
            <input readOnly value={user.name} className="mt-1.5 w-full bg-slate-50 cursor-default" />
            <input readOnly value={user.name} className="mt-1.5 w-full bg-slate-50 dark:bg-slate-900 cursor-default" />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Account ID
            <input readOnly value={user.id} className="mt-1.5 w-full bg-slate-50 cursor-default font-mono" />
            <input readOnly value={user.id} className="mt-1.5 w-full bg-slate-50 dark:bg-slate-900 cursor-default font-mono" />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Role
            <input readOnly value={user.role} className="mt-1.5 w-full bg-slate-50 cursor-default" />
            <input readOnly value={user.role} className="mt-1.5 w-full bg-slate-50 dark:bg-slate-900 cursor-default" />
          </label>
          <p className="text-xs text-slate-400 pt-2 border-t border-slate-100">
          <p className="text-xs text-slate-400 dark:text-slate-500 pt-2 border-t border-slate-100 dark:border-white/5">
            Contact your college administrator to connect or update your enrolled academic records.
          </p>
        </div>
      </Panel>
    </>
  );
}
