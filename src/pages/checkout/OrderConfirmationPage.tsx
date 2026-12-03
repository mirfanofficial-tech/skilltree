import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ClipboardList, FileText, LayoutDashboard } from 'lucide-react';
import { CheckmarkDraw } from '@/components/animation/CheckmarkDraw';
import { Confetti } from '@/components/animation/Confetti';
import { Reveal } from '@/components/animation/Reveal';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody } from '@/components/ui/Card';
import { InfoNote } from '@/components/ui/Misc';
import { EmptyState, ErrorState, PageLoading } from '@/components/ui/States';
import { orderService } from '@/services/orderService';
import { formatCurrency, formatDate } from '@/utils/format';
import { isManualPaymentMethod, paymentMethodLabel } from '@/utils/payment';

/** Confirmation screen shown immediately after a successful order submission. */
export default function OrderConfirmationPage() {
  const { orderId = '' } = useParams<{ orderId: string }>();
  const orderQuery = useQuery({
    queryKey: ['order', orderId],
    queryFn: () => orderService.detail(orderId),
    enabled: Boolean(orderId),
  });

  if (orderQuery.isLoading) return <PageLoading label="Loading your confirmation…" />;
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

  return (
    <Reveal className="mx-auto max-w-2xl space-y-6">
      <Card>
        <CardBody className="space-y-6 text-center">
          <div className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-300">
            <Confetti />
            <CheckmarkDraw className="h-9 w-9" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Thanks for your order!
            </h1>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              A confirmation has been recorded for order {order.number}.
            </p>
          </div>

          <dl className="mx-auto grid max-w-md gap-4 rounded-xl bg-slate-50 p-5 text-left dark:bg-slate-800/50 sm:grid-cols-2">
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Order number</dt>
              <dd className="mt-1 font-semibold text-slate-900 dark:text-white">{order.number}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Amount</dt>
              <dd className="mt-1 font-semibold text-slate-900 dark:text-white">
                {formatCurrency(order.amount, order.currency)}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Status</dt>
              <dd className="mt-1"><StatusBadge status={order.status} /></dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Payment method</dt>
              <dd className="mt-1 font-semibold text-slate-900 dark:text-white">
                {paymentMethodLabel(order.paymentMethod)}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Placed on</dt>
              <dd className="mt-1 font-semibold text-slate-900 dark:text-white">{formatDate(order.createdAt, true)}</dd>
            </div>
          </dl>

          {order.status === 'pending' && isManualPaymentMethod(order.paymentMethod) && (
            <InfoNote tone="warning">
              Your {paymentMethodLabel(order.paymentMethod)} payment is awaiting confirmation. Track its progress on the
              order status page.
            </InfoNote>
          )}

          <div className="flex flex-col justify-center gap-2 sm:flex-row">
            <Link to={`/orders/${order.id}/status`}>
              <Button>
                <ClipboardList className="h-4 w-4" aria-hidden="true" /> Track order
              </Button>
            </Link>
            <Link to={`/orders/${order.id}/invoice`}>
              <Button variant="outline">
                <FileText className="h-4 w-4" aria-hidden="true" /> View invoice
              </Button>
            </Link>
            <Link to="/dashboard">
              <Button variant="ghost">
                <LayoutDashboard className="h-4 w-4" aria-hidden="true" /> Go to dashboard
              </Button>
            </Link>
          </div>
        </CardBody>
      </Card>
    </Reveal>
  );
}
