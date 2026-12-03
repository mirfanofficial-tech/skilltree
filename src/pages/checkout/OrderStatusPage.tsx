import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Check, Clock3, FileText, RotateCw, X } from 'lucide-react';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { InfoNote, PageHeader } from '@/components/ui/Misc';
import { EmptyState, ErrorState, PageLoading } from '@/components/ui/States';
import { orderService } from '@/services/orderService';
import type { OrderStatus } from '@/types';
import { formatCurrency, formatDate } from '@/utils/format';
import { isManualPaymentMethod, paymentMethodLabel } from '@/utils/payment';

const stepByStatus: Record<OrderStatus, number> = {
  pending: 1,
  approved: 2,
  paid: 3,
  rejected: 2,
  refunded: 3,
};

/** Live-ish order status view with a simple timeline and refresh control. */
export default function OrderStatusPage() {
  const { id = '' } = useParams<{ id: string }>();
  const orderQuery = useQuery({
    queryKey: ['order', id],
    queryFn: () => orderService.detail(id),
    enabled: Boolean(id),
  });

  if (orderQuery.isLoading) return <PageLoading label="Loading order status…" />;
  if (orderQuery.isError) {
    return (
      <ErrorState
        message={orderQuery.error.message || 'We could not load this order.'}
        onRetry={() => void orderQuery.refetch()}
      />
    );
  }
  if (!orderQuery.data) {
    return (
      <EmptyState
        title="Order not found"
        description="We could not find the order referenced by this link."
        action={<Link to="/dashboard/orders"><Button>View my orders</Button></Link>}
      />
    );
  }

  const order = orderQuery.data;
  const currentStep = stepByStatus[order.status];
  const isRejected = order.status === 'rejected';
  const steps = [
    { title: 'Order placed', description: `Order ${order.number} was received.` },
    {
      title: 'Payment submitted',
      description: isManualPaymentMethod(order.paymentMethod)
        ? `${paymentMethodLabel(order.paymentMethod)} details and proof were submitted.`
        : 'Gateway payment was completed.',
    },
    { title: 'Admin review', description: 'Our team checks the payment details.' },
    {
      title:
        isRejected ? 'Order rejected' : order.status === 'refunded' ? 'Order refunded' : 'Completed',
      description:
        isRejected
          ? 'This order was not approved. Contact support if you think this is a mistake.'
          : order.status === 'refunded'
            ? 'This order was refunded.'
            : 'Your courses are unlocked.',
    },
  ];

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        eyebrow="Order tracking"
        title={`Order ${order.number}`}
        description={`Placed ${formatDate(order.createdAt, true)} for ${order.packageName}.`}
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              loading={orderQuery.isFetching}
              onClick={() => void orderQuery.refetch()}
            >
              <RotateCw className="h-4 w-4" aria-hidden="true" /> Refresh
            </Button>
            <Link to={`/orders/${order.id}/invoice`}>
              <Button variant="outline" size="sm">
                <FileText className="h-4 w-4" aria-hidden="true" /> Invoice
              </Button>
            </Link>
          </>
        }
      />

      <Card>
        <CardHeader
          title="Current status"
          description={`Payment method: ${paymentMethodLabel(order.paymentMethod)}`}
          action={<StatusBadge status={order.status} />}
        />
        <CardBody className="space-y-5">
          <dl className="grid gap-4 sm:grid-cols-3">
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Amount</dt>
              <dd className="mt-1 font-semibold text-slate-900 dark:text-white">
                {formatCurrency(order.amount, order.currency)}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Reference</dt>
              <dd className="mt-1 break-words font-semibold text-slate-900 dark:text-white">
                {order.paymentReference || '—'}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Updated</dt>
              <dd className="mt-1 font-semibold text-slate-900 dark:text-white">{formatDate(order.updatedAt, true)}</dd>
            </div>
          </dl>

          {order.status === 'pending' && isManualPaymentMethod(order.paymentMethod) && (
            <InfoNote tone="warning">
              {paymentMethodLabel(order.paymentMethod)} instructions: include reference{' '}
              <strong>{order.paymentReference || order.number}</strong> with your payment and attach proof of payment.{' '}
              {order.proofUrl ? 'Your proof has been submitted and is awaiting review.' : 'Upload your proof in order details.'}{' '}
              Your courses unlock once an admin approves the order.
            </InfoNote>
          )}

          <ol className="relative space-y-6 border-l border-slate-200 pl-6 dark:border-slate-700" aria-label="Order timeline">
            {steps.map((step, index) => {
              const reached = index <= currentStep;
              const isCurrent = index === currentStep;
              const failed = isCurrent && isRejected;
              return (
                <li key={step.title} className="relative" aria-current={isCurrent ? 'step' : undefined}>
                  <span
                    className={`absolute -left-[31px] flex h-5 w-5 items-center justify-center rounded-full ring-4 ring-white dark:ring-slate-900 ${
                      failed
                        ? 'bg-rose-600 text-white'
                        : reached
                          ? 'bg-brand-600 text-white'
                          : 'bg-slate-200 text-slate-500 dark:bg-slate-700 dark:text-slate-300'
                    }`}
                    aria-hidden="true"
                  >
                    {failed ? (
                      <X className="h-3 w-3" />
                    ) : reached ? (
                      <Check className="h-3 w-3" />
                    ) : (
                      <Clock3 className="h-3 w-3" />
                    )}
                  </span>
                  <p
                    className={`text-sm font-semibold ${
                      reached ? 'text-slate-900 dark:text-white' : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {step.title}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{step.description}</p>
                </li>
              );
            })}
          </ol>
        </CardBody>
      </Card>

      <div className="flex flex-wrap gap-2">
        <Link to="/dashboard/orders">
          <Button variant="outline">All orders</Button>
        </Link>
        <Link to="/dashboard">
          <Button variant="ghost">Dashboard</Button>
        </Link>
      </div>
    </div>
  );
}
