import { useState } from 'react';
import clsx from 'clsx';
import { BookOpen } from 'lucide-react';
import { gradientFor } from '@/utils/format';

/** Lightweight placeholder artwork that works offline and respects dark mode. */
export function CourseThumb({
  title,
  className,
  label,
  src,
  priority,
}: {
  title: string;
  className?: string;
  label?: string;
  /** The course's cover image; the generated artwork shows when it is missing or fails to load. */
  src?: string;
  /** Load at once instead of lazily, for the first image on a page. */
  priority?: boolean;
}) {
  const [broken, setBroken] = useState(false);
  if (src && !broken) {
    return (
      <div className={clsx('relative overflow-hidden bg-slate-200 dark:bg-slate-800', className)}>
        <img
          src={src}
          alt={`${title} course thumbnail`}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setBroken(true)}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }
  return (
    <div
      className={clsx(
        'relative flex items-center justify-center overflow-hidden bg-gradient-to-br text-white transition-transform duration-300 ease-out motion-reduce:transform-none',
        gradientFor(title),
        className,
      )}
      role="img"
      aria-label={`${title} course artwork`}
    >
      <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-white/15" aria-hidden="true" />
      <div className="absolute -bottom-14 -left-8 h-36 w-36 rounded-full bg-black/10" aria-hidden="true" />
      <div className="relative flex flex-col items-center gap-2 px-3 text-center">
        <BookOpen className="h-7 w-7 opacity-90" aria-hidden="true" />
        <span className="line-clamp-2 text-sm font-semibold leading-tight drop-shadow-sm">
          {label || title}
        </span>
      </div>
    </div>
  );
}
