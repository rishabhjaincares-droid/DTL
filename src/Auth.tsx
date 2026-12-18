import { useEffect, useState, type ReactNode } from 'react';
import { GraduationCap, ArrowRight, Check, TrendingUp, Sparkles, Eye, EyeOff } from 'lucide-react';
import SpotlightCard from './components/react-bits/SpotlightCard';
import BlurText from './components/react-bits/BlurText';
import ShinyText from './components/react-bits/ShinyText';
import Particles from './components/react-bits/Particles';
import { useTheme, ThemeToggle } from './ui';

export type Account = { id: string; name: string; role: 'Student' | 'Teacher'; rollNo?: string };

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
    await Promise.allSettled([
      authRequest('sign-out', {}),
      fetch('/api/demo/session', {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' }
      })
    ]);
    setUser(null);
    location.hash = 'Login';
  };

  if (loading || error) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 dark:bg-[#080c14] p-6 text-center text-slate-900 dark:text-white">
        <div className="inline-flex items-center gap-2.5 text-xl font-bold tracking-tight mb-6">
          <span className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shadow-xs">
            <GraduationCap size={18} />
          </span>
          scholarly.
        </div>
        <h1 className="text-xl font-semibold mb-2">
          {loading ? 'Verifying your session…' : 'Connection unavailable'}
        </h1>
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

type AuthMode = 'login' | 'signup' | 'forgot' | 'reset';

function resolveAuthMode(): AuthMode {
  const params = new URLSearchParams(location.search);
  if (params.get('resetToken') || location.hash === '#Reset') return 'reset';
  if (location.hash === '#Forgot') return 'forgot';
  if (location.hash === '#Signup') return 'signup';
  return 'login';
}

function AuthPage({ onAuthenticated }: { onAuthenticated: () => Promise<void> }) {
  const { isDark } = useTheme();
  const [mode, setMode] = useState<AuthMode>(() => resolveAuthMode());
  const signup = mode === 'signup';
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [resetToken, setResetToken] = useState(() => new URLSearchParams(location.search).get('resetToken') ?? '');
  const [demoEnabled, setDemoEnabled] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/auth/demo-status')
      .then(r => (r.ok ? r.json() : { demoEnabled: false }))
      .then(data => {
        if (active && data?.demoEnabled) setDemoEnabled(true);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  async function enterDemo(role: 'Student' | 'Teacher') {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/demo/session', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result?.error ?? 'Demo login failed.');
      await onAuthenticated();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Unable to enter demo workspace.');
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    const validHashes = ['#Login', '#Signup', '#Forgot', '#Reset'];
    const route = () => {
      if (!validHashes.includes(location.hash)) history.replaceState(null, '', '#Login');
      setMode(resolveAuthMode());
      const tokenParam = new URLSearchParams(location.search).get('resetToken');
      if (tokenParam) setResetToken(tokenParam);
      setError('');
      window.scrollTo(0, 0);
    };
    window.scrollTo(0, 0);
    if (!validHashes.includes(location.hash)) {
      history.replaceState(null, '', resolveAuthMode() === 'reset' ? '#Reset' : '#Login');
    }
    window.addEventListener('hashchange', route);
    return () => window.removeEventListener('hashchange', route);
  }, []);

  useEffect(() => {
    const titles: Record<AuthMode, string> = {
      login: 'Log in',
      signup: 'Create account',
      forgot: 'Forgot password',
      reset: 'Reset password'
    };
    document.title = titles[mode] + ' | scholarly.';
  }, [mode]);

  return (
    <main className="min-h-screen grid grid-cols-1 lg:grid-cols-2 bg-slate-50 dark:bg-[#080c14] font-sans text-slate-900 dark:text-slate-100 antialiased selection:bg-indigo-500 selection:text-white transition-colors duration-250">
      {/* Left visual column */}
      <section className="relative hidden lg:flex flex-col justify-between p-12 bg-indigo-50/50 dark:bg-[#0b101c] border-r border-slate-200/80 dark:border-white/10 overflow-hidden" aria-label="Welcome to Scholarly">
        <div className="absolute inset-0 pointer-events-none opacity-40 dark:opacity-20">
          <Particles particleColors={['#6366f1', '#a855f7']} particleCount={60} particleSpread={10} speed={0.08} />
        </div>

        <div className="relative z-10 flex items-center justify-between">
          <a className="inline-flex items-center gap-2.5 text-xl font-bold tracking-tight text-slate-900 dark:text-white group" href="#Login">
            <span className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shadow-xs group-hover:scale-105 transition-transform">
              <GraduationCap size={18} />
            </span>
            <span>scholarly.</span>
          </a>
          <ThemeToggle />
        </div>

        <div className="relative z-10 max-w-md my-auto space-y-6">
          <div className="space-y-2">
            <span className="text-[11px] font-bold uppercase tracking-widest text-indigo-600 dark:text-indigo-400">
              <ShinyText text="YOUR NEXT CHAPTER STARTS HERE" speed={4} />
            </span>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-[1.15]">
              <BlurText text="A little more clarity. A lot more possibility." delay={20} />
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed pt-1">
              One place for your classes, deadlines, and the progress you make every day.
            </p>
          </div>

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
          <div className="flex items-center justify-between mb-6">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/80 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shadow-xs">
              {signup ? <Sparkles size={20} /> : <GraduationCap size={20} />}
            </div>
            <div className="lg:hidden">
              <ThemeToggle />
            </div>
          </div>

          <p className="text-[11px] font-bold uppercase tracking-widest text-indigo-600 dark:text-indigo-400 mb-1">
            <ShinyText
              text={
                mode === 'signup'
                  ? 'MAKE ROOM FOR WHAT’S NEXT'
                  : mode === 'forgot' || mode === 'reset'
                    ? 'ACCOUNT RECOVERY'
                    : 'YOUR WORKSPACE AWAITS'
              }
              speed={4}
              color={isDark ? '#818cf8' : '#4f46e5'}
              shineColor={isDark ? '#ffffff' : '#a5b4fc'}
            />
          </p>

          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white mb-1">
            {mode === 'signup'
              ? 'Create your account'
              : mode === 'forgot'
                ? 'Forgot your password?'
                : mode === 'reset'
                  ? 'Set a new password'
                  : 'Welcome back.'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-6 leading-relaxed">
            {mode === 'signup'
              ? 'Start bringing your academic life together.'
              : mode === 'forgot'
                ? 'Enter your email address to request a password reset link.'
                : mode === 'reset'
                  ? 'Paste your reset token and choose a new password (at least 12 characters).'
                  : 'Log in to pick up right where you left off.'}
          </p>

          {notice && (
            <div className="mb-4 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/50 text-xs text-emerald-700 dark:text-emerald-300 font-medium" role="status">
              {notice}
            </div>
          )}

          <form
            key={mode}
            onSubmit={async event => {
              event.preventDefault();
              if (busy) return;
              setError('');
              setNotice('');
              const form = new FormData(event.currentTarget);

              if (mode === 'forgot') {
                const email = String(form.get('email')).trim().toLowerCase();
                setBusy(true);
                try {
                  await authRequest('request-password-reset', {
                    email,
                    redirectTo: `${location.origin}/#Reset`
                  });
                  setNotice(
                    'If an account exists for that email, a reset link has been sent (or logged on the server if email delivery is not configured).'
                  );
                } catch (problem) {
                  setError(problem instanceof Error ? problem.message : 'Unable to request password reset.');
                } finally {
                  setBusy(false);
                }
                return;
              }

              if (mode === 'reset') {
                const token = String(form.get('token') ?? resetToken).trim();
                const password = String(form.get('password'));
                if (!token) {
                  setError('Enter the reset token from your reset link.');
                  return;
                }
                if (password !== form.get('confirmPassword')) {
                  setError('Your passwords do not match.');
                  return;
                }
                setBusy(true);
                try {
                  await authRequest('reset-password', { newPassword: password, token });
                  if (location.search.includes('resetToken')) {
                    history.replaceState(null, '', `${location.pathname}#Login`);
                  } else {
                    location.hash = 'Login';
                  }
                  setResetToken('');
                  setMode('login');
                  setNotice('Your password has been reset. You can now log in with your new password.');
                } catch (problem) {
                  setError(problem instanceof Error ? problem.message : 'Unable to reset password. The token may be invalid or expired.');
                } finally {
                  setBusy(false);
                }
                return;
              }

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
                        rollNo: String(form.get('rollNo') ?? '').trim(),
                        instituteCode: String(form.get('instituteCode') ?? '').trim(),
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
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Roll number <span className="font-normal text-slate-400">(optional)</span>
                    </label>
                    <input
                      name="rollNo"
                      autoComplete="off"
                      placeholder="e.g. CS2409"
                      maxLength={30}
                      className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#101625] px-3.5 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all shadow-2xs font-mono uppercase"
                    />
                  </div>
                </div>
              )}

              {mode !== 'reset' && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Email address</label>
                  <input
                    type="email"
                    name="email"
                    autoComplete="email"
                    placeholder="alex.m@college.edu"
                    required
                    maxLength={254}
                    className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#101625] px-3.5 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all shadow-2xs"
                  />
                </div>
              )}

              {mode === 'reset' && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Reset token</label>
                  <input
                    name="token"
                    autoComplete="off"
                    value={resetToken}
                    onChange={e => setResetToken(e.target.value)}
                    placeholder="Paste your reset token"
                    required
                    maxLength={256}
                    className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#101625] px-3.5 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all shadow-2xs font-mono"
                  />
                </div>
              )}

              {mode !== 'forgot' && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {mode === 'reset' ? 'New password' : 'Password'}
                    </label>
                    {mode === 'login' && (
                      <a
                        href="#Forgot"
                        onClick={() => {
                          setNotice('');
                          setError('');
                        }}
                        className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                      >
                        Forgot password?
                      </a>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      name="password"
                      autoComplete={signup || mode === 'reset' ? 'new-password' : 'current-password'}
                      placeholder={signup || mode === 'reset' ? 'At least 12 characters' : 'Enter your password'}
                      required
                      minLength={signup || mode === 'reset' ? 12 : 1}
                      maxLength={128}
                      aria-describedby={signup || mode === 'reset' ? 'password-help' : undefined}
                      className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#101625] px-3.5 py-2.5 pr-10 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all shadow-2xs"
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowPassword(value => !value)}
                      className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
                    >
                      {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>
              )}

              {(signup || mode === 'reset') && (
                <>
                  <small id="password-help" className="block text-[11px] text-slate-400 dark:text-slate-500">
                    Use at least 12 characters. A long, unique passphrase works well.
                  </small>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {mode === 'reset' ? 'Confirm new password' : 'Confirm password'}
                    </label>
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
                </>
              )}

              {signup && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Institute code <span className="font-normal text-slate-400">(optional)</span>
                    </label>
                    <input
                      name="instituteCode"
                      autoComplete="off"
                      placeholder="e.g. RVCE or RVCE-FAC-..."
                      maxLength={40}
                      className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#101625] px-3.5 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all shadow-2xs font-mono uppercase"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Invitation code <span className="font-normal text-slate-400">(optional)</span>
                    </label>
                    <input
                      name="invitationCode"
                      autoComplete="off"
                      placeholder="e.g. INV-ABCD-1234"
                      maxLength={128}
                      className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#101625] px-3.5 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all shadow-2xs font-mono"
                    />
                  </div>
                  <p className="sm:col-span-2 text-[11px] text-slate-400 dark:text-slate-500">
                    Leave blank to auto-match your college email domain or join Scholarly Campus. Faculty invite codes register a Teacher account.
                  </p>
                </div>
              )}

              {error && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 text-xs text-rose-700 dark:text-rose-300 font-medium" role="alert">
                  {error}
                </div>
              )}

              <button
                className="w-full mt-2 py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs shadow-xs hover:shadow-indigo-500/25 transition-all flex items-center justify-center gap-1.5 disabled:opacity-50"
                type="submit"
                disabled={busy}
              >
                <span>
                  {busy
                    ? 'Please wait…'
                    : mode === 'signup'
                      ? 'Create account'
                      : mode === 'forgot'
                        ? 'Send reset link'
                        : mode === 'reset'
                          ? 'Update password'
                          : 'Log in'}
                </span>
                <ArrowRight size={14} />
              </button>
            </fieldset>
          </form>

          <p className="mt-6 text-center text-xs text-slate-500 dark:text-slate-400 space-x-2">
            {mode === 'forgot' ? (
              <>
                <a href="#Reset" className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">
                  I have a reset token
                </a>
                <span>·</span>
                <a href="#Login" className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">
                  Back to log in
                </a>
              </>
            ) : mode === 'reset' ? (
              <a href="#Login" className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">
                Back to log in
              </a>
            ) : (
              <>
                <span>{signup ? 'Already have an account?' : 'New to Scholarly?'}</span>
                <a
                  href={signup ? '#Login' : '#Signup'}
                  aria-disabled={busy}
                  onClick={event => {
                    if (busy) event.preventDefault();
                    setNotice('');
                  }}
                  className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  {signup ? 'Log in' : 'Create an account'}
                </a>
              </>
            )}
          </p>

          {demoEnabled && (
            <div className="mt-5 p-3.5 rounded-2xl border border-indigo-200/80 dark:border-indigo-500/30 bg-indigo-50/60 dark:bg-indigo-950/30 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                  Quick Evaluator Demo
                </span>
                <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">1-click workspace access</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void enterDemo('Student')}
                  className="px-3 py-2 rounded-xl bg-white dark:bg-[#101625] border border-slate-200 dark:border-white/10 hover:border-indigo-400 text-[11px] font-semibold text-slate-800 dark:text-slate-200 transition-colors"
                >
                  Student · Alex
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void enterDemo('Teacher')}
                  className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold transition-colors"
                >
                  Teacher · Dr. Maya
                </button>
              </div>
            </div>
          )}

          <p className="mt-6 text-center text-[11px] text-slate-400 dark:text-slate-500">
            Your workspace is private to your account.
          </p>
        </div>

        <small className="text-[11px] text-slate-400 dark:text-slate-500 text-center mt-auto pt-8">
          scholarly. · A clearer way to move forward.
        </small>
      </section>
    </main>
  );
}
