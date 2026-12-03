import { useEffect, useState, useRef, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import clsx from 'clsx';
import { Check, Clipboard, Search } from 'lucide-react';
import { CountUp } from '@/components/animation/CountUp';
import { animation } from '@/config/animation';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { Button } from './Button';
import { Input } from './FormField';

export function ProgressBar({
  value,
  className,
  showLabel = false,
}: {
  value: number;
  className?: string;
  showLabel?: boolean;
}) {
  const reduced = useReducedMotion();
  const safe = Math.max(0, Math.min(100, Math.round(value || 0)));

  return (
    <div className="flex items-center gap-3">
      <div
        className={clsx('h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800', className)}
        role="progressbar"
        aria-valuenow={safe}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <motion.div
          className="h-full rounded-full bg-brand-600"
          initial={false}
          animate={{ width: `${safe}%` }}
          transition={{ duration: reduced ? 0 : animation.duration.slow, ease: 'easeOut' }}
        />
      </div>
      {showLabel && <span className="w-10 shrink-0 text-right text-xs font-semibold text-slate-600 dark:text-slate-300">{safe}%</span>}
    </div>
  );
}

export function Slider({
  value,
  onChange,
  onChangeEnd,
  min = 0,
  max = 100,
  className,
  showLabel = true,
}: {
  value: number;
  onChange: (value: number) => void;
  onChangeEnd: (value: number) => void;
  min?: number;
  max?: number;
  className?: string;
  showLabel?: boolean;
}) {
  const reduced = useReducedMotion();
  const [active, setActive] = useState(false);
  const timeoutId = useRef<number>(0);

  const thumbLeft = `${((value ?? min) - min) / (max - min) * 100}%`;

  return (
    <div
      className={clsx(
        'relative w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 select-none',
        className,
      )}
    >
      <motion.div
        className={clsx(
          'absolute top-0 left-0 h-full w-full rounded-full bg-gradient-to-r from-brand-500 via-brand-400 to-brand-300 transition-colors duration-300 ease-out',
          value > 0 && 'bg-gradient-to-br from-brand-600 via-brand-500 to-brand-400',
        )}
        role="progressbar"
        aria-valuenow={Math.round(value)}
        aria-valuemin={min}
        aria-valuemax={max}
      />
      {showLabel && (
        <span
          className={clsx(
            'absolute top-1/2 -translate-x-1/2 transform transition-transform duration-300 ease-out motion-reduce:transform-none',
            reduced && 'opacity-0',
          )}
        >
          {Math.round(value)}%
        </span>
      )}
      <motion.div
        className={clsx(
          `absolute top-[calc((16 - 2) / 2)] left-${thumbLeft} h-4 w-4 rounded-full border-2 border-slate-200 dark:border-slate-800 flex items-center justify-center text-xs cursor-pointer transition-transform duration-300 ease-out motion-reduce:transform-none hover:scale-125`,
          reduced && 'scale-[0.85]',
        )}
        onMouseDown={(e) => {
          e.preventDefault();
          setActive(true);
          timeoutId.current = window.setTimeout(() => setActive(true), 150);
        }}
        onMouseUp={(e) => {
          e.preventDefault();
          clearTimeout(timeoutId.current);
          setActive(false);
          onChangeEnd(Math.round(value));
        }}
        onMouseLeave={() => {
          clearTimeout(timeoutId.current);
          setActive(false);
        }}
        onMouseMove={(e) => {
          if (!active) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const percent = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
          onChange(min + ((max - min) * percent) / 100);
        }}
      >
        <motion.span className="sr-only">Progress</motion.span>
      </motion.div>
    </div>
  );
}

export function StatCard({
  label,
  value,
  icon,
  subtext,
  tone = 'brand',
  countUpValue,
  countUpFormat,
  countUpDecimals = 0,
}: {
  label: string;
  value: ReactNode;
  icon?: ReactNode;
  subtext?: ReactNode;
  tone?: 'brand' | 'emerald' | 'amber' | 'sky' | 'rose';
  countUpValue?: number;
  countUpFormat?: (value: number) => string;
  countUpDecimals?: number;
}) {
  const tones = {
    brand: 'bg-brand-50 text-brand-600 dark:bg-brand-950 dark:text-brand-300',
    emerald: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-300',
    amber: 'bg-amber-50 text-amber-600 dark:bg-amber-950 dark:text-amber-300',
    sky: 'bg-sky-50 text-sky-600 dark:bg-sky-950 dark:text-sky-300',
    rose: 'bg-rose-50 text-rose-600 dark:bg-rose-950 dark:text-rose-300',
  };

  const display =
    countUpValue === undefined ? (
      value
    ) : (
      <CountUp value={countUpValue} decimals={countUpDecimals} format={countUpFormat} />
    );

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{label}</p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{display}</p>
          {subtext && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{subtext}</p>}
        </div>
        {icon && <div className={clsx('rounded-xl p-2.5', tones[tone])}>{icon}</div>}
      </div>
    </div>
  );
}

export function SearchInput({
  value,
  onChange,
  placeholder = 'Search…',
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <div className={clsx('relative', className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <Input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="pl-9"
        aria-label={placeholder}
      />
    </div>
  );
}

export function CopyButton({
  value,
  label = 'Copy',
  variant = 'outline',
  size = 'sm',
}: {
  value: string;
  label?: string;
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
}) {
  const reduced = useReducedMotion();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return undefined;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      // Fallback: use document execCommand for contexts where Clipboard API is blocked
      try {
        const textarea = document.createElement('textarea');
        textarea.value = value;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
        setCopied(true);
      } catch (fallbackError) {
        // Even fallback failed; user can manually copy
        setCopied(false);
      }
    }
  };

  return (
    <Button type="button" variant={variant} size={size} onClick={copy} aria-label={`Copy ${label.toLowerCase()}`}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={copied ? 'copied' : 'idle'}
          className="inline-flex items-center gap-2"
          initial={{ opacity: 0, scale: reduced ? 1 : 0.85 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: reduced ? 1 : 0.85 }}
          transition={{ duration: reduced ? 0.1 : animation.duration.fast }}
        >
          {copied ? <Check className="h-4 w-4 text-emerald-500" /> : <Clipboard className="h-4 w-4" />}
          {copied ? 'Copied' : label}
        </motion.span>
      </AnimatePresence>
    </Button>
  );
}

export function PageHeader({
  title,
  description,
  actions,
  eyebrow,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  eyebrow?: string;
}) {
  return (
    <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1 className="mt-3 font-display text-[1.9rem] font-semibold leading-[1.1] tracking-tight text-ink-950 dark:text-white sm:text-[2.5rem]">
          {title}
        </h1>
        {description && (
          <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-ink-500 dark:text-ink-400">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function InfoNote({
  children,
  tone = 'info',
}: {
  children: ReactNode;
  tone?: 'info' | 'warning' | 'success';
}) {
  const tones = {
    info: 'border-brand-200 bg-brand-50 text-brand-900 dark:border-brand-800 dark:bg-brand-950/50 dark:text-brand-100',
    warning: 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-100',
    success: 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-100',
  };
  return <div className={clsx('rounded-xl border px-4 py-3 text-sm', tones[tone])}>{children}</div>;
}
