import React, { useEffect, useRef, useState, createContext, useContext, type ReactNode } from 'react';
import assetManifest from './assets.json';
import remainingAssets from './remaining-assets.json';
import SpotlightCard from './components/react-bits/SpotlightCard';
import CountUp from './components/react-bits/CountUp';
import BlurText from './components/react-bits/BlurText';
import ShinyText from './components/react-bits/ShinyText';
import ClickSpark from './components/react-bits/ClickSpark';
import Magnet from './components/react-bits/Magnet';
import GradientText from './components/react-bits/GradientText';
import DecryptedText from './components/react-bits/DecryptedText';
import {
  GraduationCap,
  LayoutDashboard,
  CalendarClock,
  Files,
  FileText,
  BarChart2,
  CalendarCheck,
  CalendarDays,
  User,
  Users,
  CloudUpload,
  BookOpen,
  Send,
  Plus,
  Trash2,
  CheckCircle2,
  Clock,
  Sparkles,
  ShieldCheck,
  MoreHorizontal,
  History,
  Eye,
  Download,
  Lock,
  ArrowRight,
  Check,
  X,
  AlertCircle,
  FileCheck,
  Sun,
  Moon,
  KeyRound,
  MessageSquare
} from 'lucide-react';

export { SpotlightCard, CountUp, BlurText, ShinyText, ClickSpark, Magnet, GradientText, DecryptedText };

// Theme Context
type Theme = 'light' | 'dark';

interface ThemeContextType {
  theme: Theme;
  toggleTheme: () => void;
  isDark: boolean;
}

const ThemeContext = createContext<ThemeContextType>({
  theme: 'light',
  toggleTheme: () => {},
  isDark: false
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      const saved = localStorage.getItem('scholarly:theme') as Theme;
      if (saved === 'light' || saved === 'dark') return saved;
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('scholarly:theme', theme);
    } catch {
      /* Storage quota or disabled */
    }
  }, [theme]);

  const toggleTheme = () => setTheme(prev => (prev === 'light' ? 'dark' : 'light'));

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, isDark: theme === 'dark' }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}

export function ThemeToggle({ className = '' }: { className?: string }) {
  const { isDark, toggleTheme } = useTheme();

  return (
    <button
      onClick={toggleTheme}
      type="button"
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      className={`relative p-2 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#101625] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-white/5 transition-all shadow-2xs ${className}`}
    >
      {isDark ? (
        <Sun size={15} className="text-amber-400 transition-transform rotate-0 hover:rotate-45" />
      ) : (
        <Moon size={15} className="text-indigo-600 transition-transform rotate-0 hover:-rotate-12" />
      )}
    </button>
  );
}

export function Icon({ name, source, className = '' }: { name: string; source?: string; className?: string }) {
  const iconProps = { size: 16, className: `shrink-0 ${className}` };

  switch (name) {
    case 'GraduationCap':
      return <GraduationCap {...iconProps} />;
    case 'LayoutDashboard':
      return <LayoutDashboard {...iconProps} />;
    case 'CalendarClock':
      return <CalendarClock {...iconProps} />;
    case 'Files':
      return <Files {...iconProps} />;
    case 'ChartNoAxesCombined':
    case 'ChartNoAxesCombined1':
      return <BarChart2 {...iconProps} />;
    case 'CalendarCheck':
      return <CalendarCheck {...iconProps} />;
    case 'CalendarDays':
      return <CalendarDays {...iconProps} />;
    case 'UserRound':
      return <User {...iconProps} />;
    case 'UsersRound':
      return <Users {...iconProps} />;
    case 'CloudUpload':
      return <CloudUpload {...iconProps} />;
    case 'NotebookPen':
    case 'BookOpen':
      return <BookOpen {...iconProps} />;
    case 'KeyRound':
      return <KeyRound {...iconProps} />;
    case 'MessageSquare':
      return <MessageSquare {...iconProps} />;
    case 'CircleCheck':
      return <CheckCircle2 {...iconProps} />;
    case 'Clock':
      return <Clock {...iconProps} />;
    case 'Sparkles':
      return <Sparkles {...iconProps} />;
    case 'ShieldCheck':
      return <ShieldCheck {...iconProps} />;
    case 'MoreHorizontal':
      return <MoreHorizontal {...iconProps} />;
    case 'History':
      return <History {...iconProps} />;
    case 'Eye':
      return <Eye {...iconProps} />;
    case 'Download':
      return <Download {...iconProps} />;
    case 'Lock':
      return <Lock {...iconProps} />;
    case 'ArrowRight':
      return <ArrowRight {...iconProps} />;
    case 'Check':
      return <Check {...iconProps} />;
    case 'X':
      return <X {...iconProps} />;
    case 'Send':
      return <Send {...iconProps} />;
    case 'Plus':
      return <Plus {...iconProps} />;
    case 'Trash2':
      return <Trash2 {...iconProps} />;
    case 'AlertCircle':
      return <AlertCircle {...iconProps} />;
    case 'FileCheck':
      return <FileCheck {...iconProps} />;
  }

  // Fallback to embedded SVG assets for unique portal graphics
  const key = (source || 'student') + '-img' + name;
  const asset = (remainingAssets as Record<string, { path: string }>)[key] ?? (assetManifest as Record<string, { path: string }>)[key];
  if (asset) {
    return (
      <span className={`inline-flex shrink-0 items-center justify-center ${className}`}>
        <img src={asset.path} alt="" className="w-4 h-4 object-contain" />
      </span>
    );
  }

  return null;
}

export function Badge({ children, tone = 'purple', className = '' }: { children: ReactNode; tone?: string; className?: string }) {
  const toneMap: Record<string, string> = {
    purple: 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200/60 dark:border-indigo-800/60 hover:bg-indigo-100/70',
    blue: 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200/60 dark:border-sky-800/60 hover:bg-sky-100/70',
    green: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200/60 dark:border-emerald-800/60 hover:bg-emerald-100/70',
    red: 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200/60 dark:border-rose-800/60 hover:bg-rose-100/70',
    amber: 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200/60 dark:border-amber-800/60 hover:bg-amber-100/70',
    neutral: 'bg-slate-100 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 border-slate-200/70 dark:border-slate-700/60 hover:bg-slate-200/70'
  };
  const activeTone = toneMap[tone] ?? toneMap.purple;
  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border transition-all duration-150 ${activeTone} ${className}`}>
      {children}
    </span>
  );
}

export function Panel({
  title,
  subtitle,
  action,
  children,
  className = ''
}: {
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`bg-white dark:bg-[#101625] rounded-2xl border border-slate-200/80 dark:border-white/10 shadow-[0_2px_12px_-4px_rgba(20,25,45,0.04)] dark:shadow-[0_4px_24px_-4px_rgba(0,0,0,0.5)] p-6 transition-all duration-200 hover:shadow-[0_4px_20px_-4px_rgba(20,25,45,0.06)] hover:border-slate-300/80 dark:hover:border-white/20 ${className}`}>
      {title && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5 pb-3 border-b border-slate-100 dark:border-white/5">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white tracking-tight">{title}</h2>
            {subtitle && <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>}
          </div>
          {action && <div className="shrink-0 flex items-center gap-2">{action}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export function Heading({
  eyebrow,
  title,
  subtitle,
  action
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  action?: ReactNode;
}) {
  const { isDark } = useTheme();
  return (
    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2">
      <div className="min-w-0">
        <p className="text-[11px] font-bold uppercase tracking-widest text-indigo-600 dark:text-indigo-400 mb-1 flex items-center gap-1.5">
          <ShinyText text={eyebrow} speed={3.5} color={isDark ? '#818cf8' : '#4f46e5'} shineColor={isDark ? '#ffffff' : '#a5b4fc'} />
        </p>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          <BlurText text={title} delay={15} />
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">{subtitle}</p>
      </div>
      {action && <div className="flex items-center gap-3 shrink-0 flex-wrap">{action}</div>}
    </div>
  );
}

function parseNumericValue(val: string): { isNumeric: boolean; number: number; prefix: string; suffix: string; decimals: number } {
  const trimmed = val.trim();
  const match = trimmed.match(/^([^0-9.-]*)([-+]?[0-9]*\.?[0-9]+)(.*)$/);
  if (!match) return { isNumeric: false, number: 0, prefix: '', suffix: '', decimals: 0 };
  const numStr = match[2];
  const num = parseFloat(numStr);
  if (isNaN(num)) return { isNumeric: false, number: 0, prefix: '', suffix: '', decimals: 0 };
  const decIndex = numStr.indexOf('.');
  const decimals = decIndex >= 0 ? numStr.length - decIndex - 1 : 0;
  return {
    isNumeric: true,
    number: num,
    prefix: match[1],
    suffix: match[3],
    decimals
  };
}

export function Metrics({
  items
}: {
  items: { label: string; value: string; note: string; icon: string; tone?: string }[];
}) {
  const { isDark } = useTheme();
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {items.map(item => {
        const parsed = parseNumericValue(item.value);
        return (
          <SpotlightCard
            key={item.label}
            theme={isDark ? 'dark' : 'light'}
            spotlightColor={isDark ? 'rgba(129, 140, 248, 0.22)' : 'rgba(99, 102, 241, 0.15)'}
            intensity={isDark ? 0.6 : 0.4}
            spotlightSize={280}
            className="!p-5 !rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#101625] shadow-[0_2px_10px_-3px_rgba(20,25,45,0.04)] dark:shadow-[0_4px_20px_-4px_rgba(0,0,0,0.5)] flex flex-col justify-between gap-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_8px_24px_-6px_rgba(20,25,45,0.08)] dark:hover:border-indigo-500/40"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tracking-tight">{item.label}</span>
              <span className="flex items-center justify-center w-8 h-8 rounded-xl bg-indigo-50/80 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 shrink-0">
                <Icon name={item.icon} className="text-indigo-600 dark:text-indigo-400" />
              </span>
            </div>

            <div>
              <strong className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white block font-heading">
                {parsed.isNumeric ? (
                  <CountUp
                    to={parsed.number}
                    from={0}
                    duration={1.2}
                    decimals={parsed.decimals}
                    prefix={parsed.prefix}
                    suffix={parsed.suffix}
                  />
                ) : (
                  item.value
                )}
              </strong>
              <p
                className={`text-xs mt-1.5 font-medium flex items-center gap-1 ${
                  item.tone === 'amber-text'
                    ? 'text-amber-600 dark:text-amber-400'
                    : item.tone === 'red-text'
                    ? 'text-rose-600 dark:text-rose-400'
                    : item.tone === 'green-text'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {item.note}
              </p>
            </div>
          </SpotlightCard>
        );
      })}
    </div>
  );
}

export function Chart({ teacher = false }: { teacher?: boolean }) {
  const source = teacher ? '4-60933' : 'student';
  const plotRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const plot = plotRef.current;
    if (!plot) return;
    const observer = new ResizeObserver(entries => setScale(entries[0].contentRect.width / 612));
    observer.observe(plot);
    return () => observer.disconnect();
  }, []);
  return (
    <div className="chart mt-2">
      <div className="flex items-center gap-5 text-xs text-slate-500 dark:text-slate-400 mb-3">
        <span className="flex items-center gap-1.5 font-medium">
          <Icon name="Marker" source={source} />
          {teacher ? 'Class average' : 'Your average'}
        </span>
        <span className="flex items-center gap-1.5 font-medium">
          <Icon name="Marker1" source={source} />
          {teacher ? 'Attendance' : 'Class average'}
        </span>
      </div>
      <div className="flex gap-3 h-40">
        <div className="flex flex-col justify-between w-6 shrink-0 text-slate-400 dark:text-slate-500 text-[10px] font-mono">
          {[100, 75, 50, 25].map(n => (
            <span key={n}>{n}</span>
          ))}
        </div>
        <div className="flex-1 min-w-0 h-40 relative overflow-hidden" ref={plotRef}>
          <div className="absolute inset-y-3 inset-x-0 flex flex-col justify-between pointer-events-none">
            {[0, 1, 2, 3].map(n => (
              <i key={n} className="h-px bg-slate-100 dark:bg-white/5 block w-full" />
            ))}
          </div>
          <div className="chart-layer area absolute inset-x-0 overflow-hidden top-10 h-28 z-1 origin-top-left" style={{ transform: `scaleX(${scale})`, width: 612 }}>
            <Icon name="AverageArea" source={source} />
          </div>
          <div className="chart-layer trend absolute inset-x-0 overflow-hidden top-10 h-11 z-3 origin-top-left" style={{ transform: `scaleX(${scale})`, width: 612 }}>
            <Icon name="AverageTrend" source={source} />
          </div>
          <div className="chart-layer comparison absolute inset-x-0 overflow-hidden top-12 h-11 z-2 origin-top-left" style={{ transform: `scaleX(${scale})`, width: 612 }}>
            <Icon name="ComparisonTrend" source={source} />
          </div>
        </div>
      </div>
      <div className="flex justify-between pl-9 text-slate-400 dark:text-slate-500 text-[10px] mt-2 font-mono">
        {[2, 4, 6, 8, 10, 12].map(n => (
          <span key={n}>Week {n}</span>
        ))}
      </div>
    </div>
  );
}

export function useStored<T>(key: string, initial: T): [T, (value: T | ((current: T) => T)) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      const saved = localStorage.getItem('scholarly:' + key);
      return saved ? JSON.parse(saved) : initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem('scholarly:' + key, JSON.stringify(value));
    } catch {
      /* Storage may be disabled */
    }
  }, [key, value]);
  return [value, setValue];
}

export function Select({
  value,
  onChange,
  options,
  label,
  className = ''
}: {
  value: string;
  onChange: (value: string) => void;
  options: string[];
  label: string;
  className?: string;
}) {
  return (
    <div className={`relative ${className.includes('w-full') ? 'block w-full' : 'inline-block'}`}>
      <select
        aria-label={label}
        value={options.includes(value) ? value : (options[0] ?? '')}
        onChange={e => onChange(e.target.value)}
        className={`appearance-none bg-white dark:bg-[#101625] border border-slate-200/80 dark:border-white/10 rounded-xl px-3.5 py-2 pr-9 text-xs font-medium text-slate-700 dark:text-slate-200 shadow-2xs hover:border-slate-300 dark:hover:border-white/20 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all cursor-pointer ${className}`}
      >
        {options.map(x => (
          <option key={x} value={x} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">
            {x}
          </option>
        ))}
      </select>
      <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-2.5 pl-1 text-slate-400">
        <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 20 20">
          <path d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" />
        </svg>
      </div>
    </div>
  );
}
