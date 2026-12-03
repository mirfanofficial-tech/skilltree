import type { ReactNode } from 'react';
import clsx from 'clsx';
import type {
  AffiliateStatus,
  CourseStatus,
  OrderStatus,
  PackageStatus,
  PayoutStatus,
  ReferralStatus,
  UserStatus,
} from '@/types';

export type BadgeVariant = 'brand' | 'success' | 'warning' | 'danger' | 'info' | 'neutral';

const variants: Record<BadgeVariant, string> = {
  brand: 'bg-brand-50 text-brand-700 ring-brand-200 dark:bg-brand-950 dark:text-brand-200 dark:ring-brand-800',
  success: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:ring-emerald-800',
  warning: 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:ring-amber-800',
  danger: 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950 dark:text-rose-300 dark:ring-rose-800',
  info: 'bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-950 dark:text-sky-300 dark:ring-sky-800',
  neutral: 'bg-ink-100 text-ink-600 ring-ink-200 dark:bg-ink-800 dark:text-ink-300 dark:ring-ink-700',
};

export function Badge({
  children,
  variant = 'neutral',
  className,
}: {
  children: ReactNode;
  variant?: BadgeVariant;
  className?: string;
}) {
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold tracking-tight ring-1 ring-inset',
        variants[variant],
        className,
      )}
    >
      {children}
    </span>
  );
}

const statusVariants: Record<string, BadgeVariant> = {
  active: 'success',
  verified: 'success',
  unverified: 'neutral',
  approved: 'success',
  paid: 'success',
  published: 'success',
  pending: 'warning',
  inactive: 'neutral',
  draft: 'neutral',
  rejected: 'danger',
  refunded: 'danger',
  suspended: 'danger',
};

export function StatusBadge({
  status,
  className,
}: {
  status:
    | OrderStatus
    | UserStatus
    | PackageStatus
    | CourseStatus
    | AffiliateStatus
    | PayoutStatus
    | ReferralStatus
    | string;
  className?: string;
}) {
  const label = status.charAt(0).toUpperCase() + status.slice(1).replace('_', ' ');
  return (
    <Badge variant={statusVariants[status] || 'neutral'} className={className}>
      {label}
    </Badge>
  );
}
