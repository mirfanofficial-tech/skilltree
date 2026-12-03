import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { Sprout } from 'lucide-react';

export function Logo({
  className,
  compact = false,
  inverted = false,
}: {
  className?: string;
  compact?: boolean;
  inverted?: boolean;
}) {
  return (
    <Link
      to="/"
      className={clsx(
        'group inline-flex items-center gap-2.5 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas dark:focus-visible:ring-offset-ink-950',
        className,
      )}
      aria-label="skillTree home"
    >
      <span
        className={clsx(
          'relative flex h-9 w-9 items-center justify-center rounded-[13px] shadow-sm ring-1 transition-transform duration-300 ease-out group-hover:-rotate-6 motion-reduce:transform-none',
          inverted
            ? 'bg-accent-300 text-brand-950 ring-white/20'
            : 'bg-brand-900 text-accent-300 ring-brand-950/20 dark:bg-accent-300 dark:text-brand-950',
        )}
      >
        <Sprout className="h-5 w-5" strokeWidth={2.4} aria-hidden="true" />
        <span
          className={clsx(
            'absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full ring-2',
            inverted ? 'bg-accent-400 ring-ink-950' : 'bg-accent-400 ring-canvas dark:ring-ink-950',
          )}
          aria-hidden="true"
        />
      </span>
      {!compact && (
        <span
          className={clsx(
            'font-display text-[1.35rem] font-bold leading-none tracking-tight',
            inverted ? 'text-white' : 'text-ink-950 dark:text-white',
          )}
        >
          skill
          <span className={inverted ? 'text-accent-300' : 'text-brand-700 dark:text-accent-300'}>Tree</span>
        </span>
      )}
    </Link>
  );
}
