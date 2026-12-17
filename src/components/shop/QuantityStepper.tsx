import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { Minus, Plus } from 'lucide-react';

/** A quantity box with minus and plus buttons. The number can also be typed. */
export function QuantityStepper({
  value,
  onChange,
  max,
  label,
  className,
  compact,
}: {
  value: number;
  onChange: (value: number) => void;
  max: number;
  label: string;
  className?: string;
  compact?: boolean;
}) {
  // What is typed may be empty or half-written; the real value follows when the box is left.
  const [typed, setTyped] = useState(String(value));
  useEffect(() => setTyped(String(value)), [value]);

  const set = (next: number) => onChange(Math.max(1, Math.min(max, Math.floor(next) || 1)));
  const button = clsx(
    'inline-flex shrink-0 items-center justify-center text-ink-700 transition hover:bg-ink-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-600 disabled:cursor-not-allowed disabled:opacity-40 dark:text-ink-200 dark:hover:bg-ink-800',
    compact ? 'h-9 w-8' : 'h-11 w-10',
  );
  return (
    <div
      role="group"
      aria-label={label}
      className={clsx(
        'inline-flex items-center overflow-hidden rounded-full border border-ink-200 bg-white dark:border-ink-700 dark:bg-ink-900',
        className,
      )}
    >
      <button type="button" className={button} aria-label="Decrease quantity" disabled={value <= 1} onClick={() => set(value - 1)}>
        <Minus className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      <input
        type="text"
        inputMode="numeric"
        aria-label={`${label}, quantity`}
        value={typed}
        onChange={(event) => setTyped(event.target.value.replace(/\D/g, '').slice(0, 2))}
        onBlur={() => set(Number(typed))}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            set(Number(typed));
          }
        }}
        className={clsx(
          'bg-transparent text-center text-sm font-semibold tabular-nums text-ink-950 focus:outline-none dark:text-white',
          compact ? 'h-9 w-9' : 'h-11 w-11',
        )}
      />
      <button type="button" className={button} aria-label="Increase quantity" disabled={value >= max} onClick={() => set(value + 1)}>
        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}
