import clsx from 'clsx';
import { Star } from 'lucide-react';

/** Five stars filled to `value` (0 to 5), with an optional review count. */
export function StarRating({
  value,
  count,
  className,
  size = 'sm',
}: {
  value: number;
  count?: number;
  className?: string;
  size?: 'sm' | 'md';
}) {
  const box = size === 'md' ? 'h-5 w-5' : 'h-3.5 w-3.5';
  const label = value > 0 ? `Rated ${value} out of 5${count !== undefined ? ` from ${count} reviews` : ''}` : 'No reviews yet';
  return (
    <span className={clsx('inline-flex items-center gap-1.5', className)} role="img" aria-label={label}>
      <span className="inline-flex" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((star) => {
          // A star between whole numbers is filled by the fraction.
          const fill = Math.max(0, Math.min(1, value - (star - 1)));
          return (
            <span key={star} className={clsx('relative inline-block', box)}>
              <Star className={clsx('absolute inset-0 text-ink-300 dark:text-ink-600', box)} />
              <span className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: `${fill * 100}%` }}>
                <Star className={clsx('fill-amber-400 text-amber-400', box)} />
              </span>
            </span>
          );
        })}
      </span>
      {count !== undefined && (
        <span className="text-xs text-ink-500 dark:text-ink-400" aria-hidden="true">
          {value > 0 ? `${value.toFixed(1)} (${count})` : 'No reviews'}
        </span>
      )}
    </span>
  );
}

/** Pick 1 to 5 stars. */
export function StarInput({ value, onChange, label }: { value: number; onChange: (value: number) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex gap-0.5">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          role="radio"
          aria-checked={value === star}
          aria-label={`${star} ${star === 1 ? 'star' : 'stars'}`}
          onClick={() => onChange(star)}
          className="rounded p-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600"
        >
          <Star className={clsx('h-7 w-7', star <= value ? 'fill-amber-400 text-amber-400' : 'text-ink-300 dark:text-ink-600')} />
        </button>
      ))}
    </div>
  );
}
