import type { HTMLAttributes, ReactNode } from 'react';
import clsx from 'clsx';

/** Surface container. Pass `interactive` for hover lift + shadow on clickable cards. */
interface CardProps extends HTMLAttributes<HTMLDivElement> {
  /** Adds the shared hover lift/press treatment for clickable cards. */
  interactive?: boolean;
}

export function Card({ className, interactive, ...props }: CardProps) {
  return (
    <div
      className={clsx(
        'rounded-3xl border border-ink-200/70 bg-white shadow-card dark:border-ink-800 dark:bg-ink-900',
        interactive &&
          'transition-[transform,box-shadow,border-color] duration-300 ease-out hover:-translate-y-1 hover:border-accent-300/70 hover:shadow-lift motion-reduce:transform-none motion-reduce:transition-none dark:hover:border-accent-500/50',
        className,
      )}
      {...props}
    />
  );
}

interface CardHeaderProps {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function CardHeader({ title, description, action, className }: CardHeaderProps) {
  return (
    <div
      className={clsx(
        'flex flex-col gap-3 border-b border-ink-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between dark:border-ink-800',
        className,
      )}
    >
      <div>
        <h3 className="font-display text-base font-semibold tracking-tight text-ink-950 dark:text-white">{title}</h3>
        {description && <p className="mt-1 text-sm text-ink-500 dark:text-ink-400">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function CardBody({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={clsx('p-5', className)} {...props} />;
}

export function CardFooter({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={clsx('border-t border-ink-100 px-5 py-4 dark:border-ink-800', className)}
      {...props}
    />
  );
}
