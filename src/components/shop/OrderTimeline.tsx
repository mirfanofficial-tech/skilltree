import clsx from 'clsx';
import { Check, X } from 'lucide-react';
import type { TrackedOrder } from '@/types';
import { formatDate } from '@/utils/format';
import { ORDER_STATUS } from '@/utils/shopOrder';

type Steps = Pick<TrackedOrder, 'status' | 'createdAt' | 'confirmedAt' | 'shippedAt' | 'deliveredAt' | 'closedAt'>;

/** The steps an order has been through, ending early if it was closed. */
export function OrderTimeline({ order }: { order: Steps }) {
  const closed = ['rejected', 'cancelled', 'returned'].includes(order.status);
  const steps = [
    { label: 'Order placed', at: order.createdAt },
    { label: 'Payment confirmed', at: order.confirmedAt },
    { label: 'Shipped', at: order.shippedAt },
    { label: 'Delivered', at: order.deliveredAt },
  ].filter((step) => step.at || !closed);
  if (closed) steps.push({ label: ORDER_STATUS[order.status].label, at: order.closedAt });

  return (
    <ol className="space-y-3">
      {steps.map((step, index) => {
        const failed = closed && index === steps.length - 1;
        return (
          <li key={step.label} className="flex items-start gap-3">
            <span
              className={clsx(
                'mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full',
                failed ? 'bg-rose-600 text-white' : step.at ? 'bg-brand-700 text-white' : 'bg-ink-100 dark:bg-ink-800',
              )}
              aria-hidden="true"
            >
              {failed ? <X className="h-3.5 w-3.5" /> : step.at ? <Check className="h-3.5 w-3.5" /> : null}
            </span>
            <span>
              <span className={clsx('block text-sm font-medium', step.at ? 'text-ink-950 dark:text-white' : 'text-ink-400')}>
                {step.label}
              </span>
              <span className="block text-xs text-ink-500">{step.at ? formatDate(step.at, true) : 'Waiting'}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
