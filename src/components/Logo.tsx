import { Link } from 'react-router-dom';
import clsx from 'clsx';

const GREEN = '#20a362';

/** Graduation cap over a three-branch tree. Dark parts follow the text colour. */
function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="4 5 62 66" className={className} aria-hidden="true" focusable="false">
      <path d="M33.5 7 61.5 18.5 33.5 30 6 18.5Z" fill="currentColor" />
      <path d="M24.5 26.3 33.5 30l9-3.7-.7 11.2q-.2 2.5-2.8 2.5H28q-2.6 0-2.8-2.5Z" fill={GREEN} />
      <path d="M62 19.5V34" stroke="currentColor" strokeWidth="5.4" strokeLinecap="round" />
      <circle cx="62" cy="35" r="2.8" fill={GREEN} />
      <path
        d="M33.5 44v20M33.5 49q-3 7-16 15.5M33.5 49q3 7 16 15.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="5.2"
        strokeLinecap="round"
      />
      <circle cx="33.5" cy="44.5" r="4.6" fill="currentColor" />
      {[17, 33.5, 50].map((x) => (
        <circle key={x} cx={x} cy="65" r="4.4" fill={GREEN} />
      ))}
    </svg>
  );
}

export function Logo({
  className,
  compact = false,
  inverted = false,
}: {
  className?: string;
  compact?: boolean;
  /** For use on dark backgrounds in either theme. */
  inverted?: boolean;
}) {
  return (
    <Link
      to="/"
      className={clsx(
        'group inline-flex items-center gap-2.5 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas dark:focus-visible:ring-offset-ink-950',
        inverted ? 'text-white' : 'text-[#0f1c2b] dark:text-white',
        className,
      )}
      aria-label="SkillsTree home"
    >
      <LogoMark className="h-10 w-auto shrink-0 transition-transform duration-300 ease-out group-hover:-rotate-6 motion-reduce:transform-none" />
      {!compact && (
        <span className="flex flex-col">
          <span className="font-display text-[1.45rem] font-bold leading-none tracking-tight">
            Skills<span style={{ color: GREEN }}>Tree</span>
          </span>
          <span
            className="mt-1 whitespace-nowrap text-[8px] font-bold uppercase leading-none tracking-[0.24em]"
            style={{ color: GREEN }}
          >
            Learn · Earn · Grow
          </span>
        </span>
      )}
    </Link>
  );
}
