import clsx from 'clsx';
import { BookOpen } from 'lucide-react';
import { gradientFor } from '@/utils/format';

/** Lightweight placeholder artwork that works offline and respects dark mode. */
export function CourseThumb({
  title,
  className,
  label,
}: {
  title: string;
  className?: string;
  label?: string;
}) {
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
