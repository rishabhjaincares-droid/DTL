import { useEffect, useState, type ReactNode } from 'react';
import SpotlightCard from './components/react-bits/SpotlightCard';
import BlurText from './components/react-bits/BlurText';
import ShinyText from './components/react-bits/ShinyText';
import { GraduationCap, ArrowRight, Check, CheckCircle2, TrendingUp, Sparkles, Eye, EyeOff } from 'lucide-react';
import GradientText from './components/react-bits/GradientText';
import ClickSpark from './components/react-bits/ClickSpark';
import Particles from './components/react-bits/Particles';
import { useTheme, ThemeToggle } from './ui';

export type Account = { id: string; name: string; role: 'Student' | 'Teacher' };

export async function authRequest(path: string, body?: unknown) {
  const response = await fetch('/api/auth/' + path, {
    method: body === undefined ? 'GET' : 'POST',
    credentials: 'same-origin',
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(15000),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.message ?? result.error ?? 'Unable to authenticate. Please try again.');
  return result;
}

export function AuthGate({ children }: { children: (user: Account, logout: () => Promise<void>) => ReactNode }) {
  const [user, setUser] = useState<Account | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  async function loadAccount(signal?: AbortSignal) {
    const response = await fetch('/api/workspace', {
      credentials: 'same-origin',
      signal: signal ?? AbortSignal.timeout(15000)
    });
    if (response.status === 401) {
      setUser(null);
      return;
    }
    if (!response.ok) throw new Error('Unable to load your account. Please try again.');
    const workspace = await response.json();
    setUser(workspace.user);
  }

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    void loadAccount(AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]))
      .catch(() => {
        if (!controller.signal.aborted) setError('Cannot connect to Scholarly. Check the server and try again.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    const expired = () => {
      setUser(null);
      location.hash = 'Login';
    };
    window.addEventListener('scholarly:unauthorized', expired);
    return () => {
      controller.abort();
      window.removeEventListener('scholarly:unauthorized', expired);
    };
  }, [attempt]);

  const logout = async () => {
    await authRequest('sign-out', {});
    setUser(null);
    location.hash = 'Login';
  };

  if (loading || error) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 p-6 text-center">
        <a className="inline-flex items-center gap-2.5 text-xl font-bold tracking-tight text-slate-900 mb-6" href="#Login">
          <span className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center">
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 dark:bg-[#080c14] p-6 text-center text-slate-900 dark:text-white">
        <div className="inline-flex items-center gap-2.5 text-xl font-bold tracking-tight mb-6">
          <span className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shadow-xs">
            <GraduationCap size={18} />
          </span>
          scholarly.
        </a>
        <h1 className="text-xl font-semibold text-slate-900 mb-2">
        </div>
        <h1 className="text-xl font-semibold mb-2">
          {loading ? 'Verifying your session…' : 'Connection unavailable'}
        </h1>
        <p className="text-sm text-slate-500 max-w-sm mb-6" role="status">
        <p className="text-sm text-slate-500 dark:text-slate-400 max-w-sm mb-6" role="status">
          {loading ? 'Getting your academic workspace ready.' : error}
        </p>
        {error && (
          <button
            onClick={() => setAttempt(value => value + 1)}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-xl shadow-xs transition-all"
          >
            Try again
          </button>
        )}
      </div>
    );
  }

  if (user) return children(user, logout);
  return <AuthPage onAuthenticated={async () => { await loadAccount(); }} />;
}

function AuthPage({ onAuthenticated }: { onAuthenticated: () => Promise<void> }) {
  const { isDark } = useTheme();
  const [signup, setSignup] = useState(location.hash === '#Signup');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const route = () => {
      if (!['#Login', '#Signup'].includes(location.hash)) history.replaceState(null, '', '#Login');
      setSignup(location.hash === '#Signup');
      setError('');
      window.scrollTo(0, 0);
    };
    window.scrollTo(0, 0);
    if (!['#Login', '#Signup'].includes(location.hash)) history.replaceState(null, '', '#Login');
    window.addEventListener('hashchange', route);
    return () => window.removeEventListener('hashchange', route);
  }, []);

  useEffect(() => {
    document.title = (signup ? 'Create account' : 'Log in') + ' | scholarly.';
  }, [signup]);

  return (
    <main className="min-h-screen grid grid-cols-1 lg:grid-cols-2 bg-white text-slate-900">
      {/* Left visual story column */}
      <section className="hidden lg:flex flex-col justify-between p-12 lg:p-16 bg-gradient-to-br from-indigo-50/80 via-slate-50/50 to-indigo-100/40 border-r border-slate-200/80 relative overflow-hidden" aria-label="Welcome to Scholarly">
        <a className="inline-flex items-center gap-2.5 text-xl font-bold tracking-tight text-slate-900" href="#Login">
          <span className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shadow-xs">
            <GraduationCap size={18} />
          </span>
          scholarly.
        </a>
    <ClickSpark sparkColor={isDark ? '#818cf8' : '#6366f1'} sparkSize={8} sparkRadius={16} sparkCount={6}>
      <main className="min-h-screen grid grid-cols-1 lg:grid-cols-2 bg-white dark:bg-[#080c14] text-slate-900 dark:text-slate-100 transition-colors duration-250 relative">
        {/* Floating Theme Toggle */}
        <div className="absolute top-6 right-6 z-50">
          <ThemeToggle />
        </div>

        <div className="my-auto py-12 max-w-lg">
          <span className="text-[11px] font-bold tracking-widest text-indigo-600 uppercase mb-3 block">
            <ShinyText text="YOUR NEXT CHAPTER STARTS HERE" speed={4} />
          </span>
        {/* Left visual story column with ambient Particles */}
        <section
          className="hidden lg:flex flex-col justify-between p-12 lg:p-16 bg-gradient-to-br from-indigo-50/80 via-slate-50/50 to-indigo-100/40 dark:from-[#0b101c] dark:via-[#090d16] dark:to-indigo-950/20 border-r border-slate-200/80 dark:border-white/10 relative overflow-hidden"
          aria-label="Welcome to Scholarly"
        >
          {/* Ambient Particles in canvas */}
          <div className="absolute inset-0 pointer-events-none opacity-40 dark:opacity-60">
            <Particles
              particleCount={35}
              particleSpread={8}
              speed={0.12}
              particleColors={isDark ? ['#818cf8', '#c084fc', '#38bdf8'] : ['#6366f1', '#a5b4fc', '#4f46e5']}
              moveParticlesOnHover
              particleHoverFactor={1.5}
            />
          </div>

          <h1 className="text-3xl lg:text-4xl font-bold tracking-tight text-slate-900 mb-4 leading-tight">
            <BlurText text="A little more clarity. A lot more possibility." delay={20} />
          </h1>
          <div className="flex items-center gap-2.5 relative z-10">
            <span className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shadow-xs">
              <GraduationCap size={18} />
            </span>
            <GradientText
              colors={isDark ? ['#818cf8', '#c084fc', '#38bdf8'] : ['#4f46e5', '#7c3aed', '#2563eb']}
              animationSpeed={5}
              className="text-xl font-bold tracking-tight"
            >
              scholarly.
            </GradientText>
          </div>

          <p className="text-base text-slate-600 leading-relaxed mb-8">
            One unified home for your deadlines, classes, marks, and the steady progress you make every day.
          </p>
          <div className="my-auto py-12 max-w-lg relative z-10">
            <span className="text-[11px] font-bold tracking-widest text-indigo-600 dark:text-indigo-400 uppercase mb-3 block">
              <ShinyText
                text="YOUR NEXT CHAPTER STARTS HERE"
                speed={4}
                color={isDark ? '#818cf8' : '#4f46e5'}
                shineColor={isDark ? '#ffffff' : '#a5b4fc'}
              />
            </span>

          {/* Interactive Spotlight Card */}
          <SpotlightCard
            theme="light"
            spotlightColor="rgba(99, 102, 241, 0.16)"
            intensity={0.4}
            className="!p-6 !rounded-2xl bg-white border border-slate-200/80 shadow-[0_4px_24px_-4px_rgba(20,25,45,0.08)] transform -rotate-1 transition-transform hover:rotate-0 duration-300 max-w-sm"
          >
            <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400 pb-3 border-b border-slate-100">
              <span>ACADEMIC WORKSPACE</span>
              <Sparkles size={14} className="text-indigo-600" />
            </div>
            <h1 className="text-3xl lg:text-4xl font-bold tracking-tight text-slate-900 dark:text-white mb-4 leading-tight">
              <BlurText text="A little more clarity. A lot more possibility." delay={20} />
            </h1>

            <h2 className="text-lg font-bold text-slate-900 mt-3 mb-4 tracking-tight">
              Ready for what’s next.
            </h2>
            <p className="text-base text-slate-600 dark:text-slate-400 leading-relaxed mb-8">
              One unified home for your deadlines, classes, marks, and the steady progress you make every day.
            </p>

            <div className="space-y-3">
              <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                <span className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                  <Check size={14} />
                </span>
                <div>
                  <strong className="text-xs font-semibold text-slate-900 block">Keep your goals in sight</strong>
                  <small className="text-[11px] text-slate-500">Deadlines, organized around your pace</small>
                </div>
            {/* Interactive Spotlight Card */}
            <SpotlightCard
              theme={isDark ? 'dark' : 'light'}
              spotlightColor={isDark ? 'rgba(129, 140, 248, 0.25)' : 'rgba(99, 102, 241, 0.16)'}
              intensity={isDark ? 0.6 : 0.4}
              className="!p-6 !rounded-2xl bg-white dark:bg-[#101625] border border-slate-200/80 dark:border-white/10 shadow-[0_4px_24px_-4px_rgba(20,25,45,0.08)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.6)] transform -rotate-1 transition-transform hover:rotate-0 duration-300 max-w-sm"
            >
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 pb-3 border-b border-slate-100 dark:border-white/5">
                <span>ACADEMIC WORKSPACE</span>
                <Sparkles size={14} className="text-indigo-600 dark:text-indigo-400" />
              </div>

              <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                <span className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                  <TrendingUp size={14} />
                </span>
                <div>
                  <strong className="text-xs font-semibold text-slate-900 block">See your progress clearly</strong>
                  <small className="text-[11px] text-slate-500">Marks and attendance, all in one place</small>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white mt-3 mb-4 tracking-tight">
                Ready for what’s next.
              </h2>

              <div className="space-y-3">
                <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-100 dark:border-white/5">
                  <span className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <Check size={14} />
                  </span>
                  <div>
                    <strong className="text-xs font-semibold text-slate-900 dark:text-white block">Keep your goals in sight</strong>
                    <small className="text-[11px] text-slate-500 dark:text-slate-400">Deadlines, organized around your pace</small>
                  </div>
                </div>

                <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-100 dark:border-white/5">
                  <span className="w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                    <TrendingUp size={14} />
                  </span>
                  <div>
                    <strong className="text-xs font-semibold text-slate-900 dark:text-white block">See your progress clearly</strong>
                    <small className="text-[11px] text-slate-500 dark:text-slate-400">Marks and attendance, all in one place</small>
                  </div>
                </div>
              </div>
            </div>

            <div className="h-20 flex items-end gap-2 border-b border-slate-100 px-2 mt-4 pb-2">
              {[42, 65, 53, 80, 72, 95].map((height, index) => (
                <div key={index} className="flex-1 bg-indigo-100/80 rounded-t-sm transition-all hover:bg-indigo-600" style={{ height: `${height}%` }} />
              ))}
              <div className="h-20 flex items-end gap-2 border-b border-slate-100 dark:border-white/5 px-2 mt-4 pb-2">
                {[42, 65, 53, 80, 72, 95].map((height, index) => (
                  <div
                    key={index}
                    className="flex-1 bg-indigo-100/80 dark:bg-indigo-900/50 rounded-t-sm transition-all hover:bg-indigo-600 dark:hover:bg-indigo-400"
                    style={{ height: `${height}%` }}
                  />
                ))}
              </div>

              <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-3 text-center">
                Small steps. Meaningful progress.
              </p>
            </SpotlightCard>
          </div>

          <small className="text-xs text-slate-500 dark:text-slate-400 font-medium relative z-10">
            Built for students. Connected with teachers.
          </small>
        </section>

        {/* Right authentication form column */}
        <section className="flex flex-col items-center justify-center p-8 sm:p-12 lg:p-16 min-w-0">
          <div className="w-full max-w-sm my-auto">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/80 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-6 shadow-xs">
              {signup ? <Sparkles size={20} /> : <GraduationCap size={20} />}
            </div>

            <p className="text-[11px] text-slate-400 mt-3 text-center">
              Small steps. Meaningful progress.
            <p className="text-[11px] font-bold uppercase tracking-widest text-indigo-600 dark:text-indigo-400 mb-1">
              <ShinyText
                text={signup ? 'MAKE ROOM FOR WHAT’S NEXT' : 'YOUR WORKSPACE AWAITS'}
                speed={4}
                color={isDark ? '#818cf8' : '#4f46e5'}
                shineColor={isDark ? '#ffffff' : '#a5b4fc'}
              />
            </p>
          </SpotlightCard>
        </div>

        <small className="text-xs text-slate-500 font-medium">
          Built for students. Connected with teachers.
        </small>
      </section>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white mb-1">
              {signup ? 'Create your account' : 'Welcome back.'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-6 leading-relaxed">
              {signup ? 'Start bringing your academic life together.' : 'Log in to pick up right where you left off.'}
            </p>

      {/* Right authentication form column */}
      <section className="flex flex-col items-center justify-center p-8 sm:p-12 lg:p-16 min-w-0">
        <div className="w-full max-w-sm my-auto">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-6 shadow-xs">
            {signup ? <Sparkles size={20} /> : <GraduationCap size={20} />}
          </div>
            <form
              key={signup ? 'signup' : 'login'}
              onSubmit={async event => {
                event.preventDefault();
                if (busy) return;
                setError('');
                const form = new FormData(event.currentTarget);
                const password = String(form.get('password'));
                if (signup && password !== form.get('confirmPassword')) {
                  setError('Your passwords do not match.');
                  return;
                }
                setBusy(true);
                try {
                  await authRequest(signup ? 'sign-up/email' : 'sign-in/email', {
                    email: String(form.get('email')).trim().toLowerCase(),
                    password,
                    ...(signup
                      ? {
                          name: String(form.get('name')).trim(),
                          invitationCode: String(form.get('invitationCode')).trim()
                        }
                      : {})
                  });
                  await onAuthenticated();
                } catch (problem) {
                  setError(problem instanceof Error ? problem.message : 'Unable to connect. Please try again.');
                } finally {
                  setBusy(false);
                }
              }}
              className="space-y-4"
            >
              <fieldset disabled={busy} className="space-y-4 border-0 p-0 m-0">
                {signup && (
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Full name</label>
                    <input
                      name="name"
                      autoComplete="name"
                      placeholder="Alex Morgan"
                      required
                      maxLength={100}
                      className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#101625] px-3.5 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all shadow-2xs"
                    />
                  </div>
                )}

          <p className="text-[11px] font-bold uppercase tracking-widest text-indigo-600 mb-1">
            <ShinyText text={signup ? 'MAKE ROOM FOR WHAT’S NEXT' : 'YOUR WORKSPACE AWAITS'} speed={4} />
          </p>

          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 mb-1">
            {signup ? 'Create your account' : 'Welcome back.'}
          </h2>
          <p className="text-xs text-slate-500 mb-6 leading-relaxed">
            {signup ? 'Start bringing your academic life together.' : 'Log in to pick up right where you left off.'}
          </p>

          <form
            key={signup ? 'signup' : 'login'}
            onSubmit={async event => {
              event.preventDefault();
              if (busy) return;
              setError('');
              const form = new FormData(event.currentTarget);
              const password = String(form.get('password'));
              if (signup && password !== form.get('confirmPassword')) {
                setError('Your passwords do not match.');
                return;
              }
              setBusy(true);
              try {
                await authRequest(signup ? 'sign-up/email' : 'sign-in/email', {
                  email: String(form.get('email')).trim().toLowerCase(),
                  password,
                  ...(signup
                    ? {
                        name: String(form.get('name')).trim(),
                        invitationCode: String(form.get('invitationCode')).trim()
                      }
                    : {})
                });
                await onAuthenticated();
              } catch (problem) {
                setError(problem instanceof Error ? problem.message : 'Unable to connect. Please try again.');
              } finally {
                setBusy(false);
              }
            }}
            className="space-y-4"
          >
            <fieldset disabled={busy} className="space-y-4 border-0 p-0 m-0">
              {signup && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">Full name</label>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Email address</label>
                  <input
                    name="name"
                    autoComplete="name"
                    placeholder="Alex Morgan"
                    type="email"
                    name="email"
                    autoComplete="email"
                    placeholder="alex.m@college.edu"
                    required
                    maxLength={100}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all shadow-2xs"
                    maxLength={254}
                    className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#101625] px-3.5 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all shadow-2xs"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">Email address</label>
                <input
                  type="email"
                  name="email"
                  autoComplete="email"
                  placeholder="alex.m@college.edu"
                  required
                  maxLength={254}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all shadow-2xs"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">Password</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    name="password"
                    autoComplete={signup ? 'new-password' : 'current-password'}
                    placeholder={signup ? 'At least 12 characters' : 'Enter your password'}
                    required
                    minLength={signup ? 12 : 1}
                    maxLength={128}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 pr-10 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all shadow-2xs"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword(value => !value)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 transition-colors"
                  >
                    {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              {signup && (
                <>
                  <p className="text-[11px] text-slate-400 leading-normal">
                    Use at least 12 characters. A long, unique passphrase works best.
                  </p>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700">Confirm password</label>
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Password</label>
                  <div className="relative">
                    <input
                      name="confirmPassword"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      placeholder="Repeat your password"
                      name="password"
                      autoComplete={signup ? 'new-password' : 'current-password'}
                      placeholder={signup ? 'At least 12 characters' : 'Enter your password'}
                      required
                      minLength={signup ? 12 : 1}
                      maxLength={128}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all shadow-2xs"
                      className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#101625] px-3.5 py-2.5 pr-10 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all shadow-2xs"
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowPassword(value => !value)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
                    >
                      {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700">
                      Invitation code <span className="font-normal text-slate-400">(optional)</span>
                    </label>
                    <input
                      name="invitationCode"
                      autoComplete="off"
                      placeholder="e.g. TEACHER-2026-CS2A"
                      maxLength={128}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all shadow-2xs"
                    />
                    <p className="text-[11px] text-slate-400 leading-normal">
                      Connects your teacher records or existing profile.
                </div>

                {signup && (
                  <>
                    <p className="text-[11px] text-slate-400 dark:text-slate-500 leading-normal">
                      Use at least 12 characters. A long, unique passphrase works best.
                    </p>
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Confirm password</label>
                      <input
                        name="confirmPassword"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        placeholder="Repeat your password"
                        required
                        maxLength={128}
                        className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#101625] px-3.5 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all shadow-2xs"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Invitation code <span className="font-normal text-slate-400">(optional)</span>
                      </label>
                      <input
                        name="invitationCode"
                        autoComplete="off"
                        placeholder="e.g. TEACHER-2026-CS2A"
                        maxLength={128}
                        className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#101625] px-3.5 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all shadow-2xs"
                      />
                      <p className="text-[11px] text-slate-400 dark:text-slate-500 leading-normal">
                        Connects your teacher records or existing profile.
                      </p>
                    </div>
                  </>
                )}

                {error && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs leading-relaxed" role="alert">
                    {error}
                  </div>
                </>
              )}
                )}

              {error && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs leading-relaxed" role="alert">
                  {error}
                </div>
              )}
                <button
                  className="w-full flex items-center justify-between px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs shadow-xs transition-all duration-150 active:scale-[0.99] mt-2"
                  type="submit"
                >
                  <span>{busy ? 'Please wait…' : signup ? 'Create account' : 'Log in'}</span>
                  <ArrowRight size={14} />
                </button>
              </fieldset>
            </form>

              <button
                className="w-full flex items-center justify-between px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs shadow-xs transition-all duration-150 active:scale-[0.99] mt-2"
                type="submit"
            <p className="text-center text-xs text-slate-500 dark:text-slate-400 mt-6">
              {signup ? 'Already have an account? ' : 'New to Scholarly? '}
              <a
                href={signup ? '#Login' : '#Signup'}
                aria-disabled={busy}
                onClick={event => {
                  if (busy) event.preventDefault();
                }}
                className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline transition-colors"
              >
                <span>{busy ? 'Please wait…' : signup ? 'Create account' : 'Log in'}</span>
                <ArrowRight size={14} />
              </button>
            </fieldset>
          </form>
                {signup ? 'Log in' : 'Create an account'}
              </a>
            </p>

          <p className="text-center text-xs text-slate-500 mt-6">
            {signup ? 'Already have an account? ' : 'New to Scholarly? '}
            <a
              href={signup ? '#Login' : '#Signup'}
              aria-disabled={busy}
              onClick={event => {
                if (busy) event.preventDefault();
              }}
              className="font-semibold text-indigo-600 hover:text-indigo-800 hover:underline transition-colors"
            >
              {signup ? 'Log in' : 'Create an account'}
            </a>
          </p>
            <p className="text-center text-[11px] text-slate-400 dark:text-slate-500 mt-4">
              Your workspace is private and secured.
            </p>
          </div>

          <p className="text-center text-[11px] text-slate-400 mt-4">
            Your workspace is private and secured.
          </p>
        </div>

        <small className="text-[11px] text-slate-400 mt-auto pt-6">
          scholarly. · A clearer way to move forward.
        </small>
      </section>
    </main>
          <small className="text-[11px] text-slate-400 dark:text-slate-600 mt-auto pt-6">
            scholarly. · A clearer way to move forward.
          </small>
        </section>
      </main>
    </ClickSpark>
  );
}
