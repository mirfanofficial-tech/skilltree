import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Printer } from 'lucide-react';
import { SectionReveal } from '@/components/animation/SectionReveal';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState, ErrorState, PageLoading } from '@/components/ui/States';
import { orderService } from '@/services/orderService';
import { formatCurrency, formatDate } from '@/utils/format';
import { paymentMethodLabel } from '@/utils/payment';

/** Print-friendly invoice built entirely from the invoice service response. */
export default function InvoicePage() {
  const { id = '' } = useParams<{ id: string }>();
  const invoiceQuery = useQuery({
    queryKey: ['invoice', id],
    queryFn: () => orderService.invoice(id),
    enabled: Boolean(id),
  });

  if (invoiceQuery.isLoading) return <PageLoading label="Loading invoice…" />;
  if (invoiceQuery.isError) {
    return (
      <ErrorState
        message={invoiceQuery.error.message || 'We could not load this invoice.'}
        onRetry={() => void invoiceQuery.refetch()}
      />
    );
  }
  if (!invoiceQuery.data) {
    return (
      <EmptyState
        title="Invoice not found"
        description="We could not find an invoice for this order."
        action={<Link to="/dashboard/orders"><Button>View my orders</Button></Link>}
      />
    );
  }

  const { order, buyer, business, issuedAt } = invoiceQuery.data;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          to="/dashboard/orders"
          className="inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-brand-600 dark:text-slate-400 dark:hover:text-brand-300"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to orders
        </Link>
        <Button onClick={() => window.print()}>
          <Printer className="h-4 w-4" aria-hidden="true" /> Print invoice
        </Button>
      </div>

      <Card className="print:rounded-none print:border-0 print:shadow-none">
        <div className="border-b border-slate-200 px-6 py-8 dark:border-slate-800 sm:px-10">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-lg font-bold tracking-tight text-brand-600 dark:text-brand-300">
                {business.name}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{business.address}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{business.email}</p>
            </div>
            <div className="sm:text-right">
              <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">Invoice</h1>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{order.number}</p>
              <div className="mt-2"><StatusBadge status={order.status} /></div>
            </div>
          </div>
        </div>

        <div className="grid gap-6 px-6 py-8 dark:border-slate-800 sm:grid-cols-2 sm:px-10">
          <SectionReveal index={0} aria-label="Business details">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">From</h2>
            <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">{business.name}</p>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{business.address}</p>
            <p className="text-sm text-slate-600 dark:text-slate-300">{business.email}</p>
          </SectionReveal>
          <SectionReveal index={1} aria-label="Buyer details">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Bill to</h2>
            <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">{buyer.name}</p>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{buyer.email}</p>
          </SectionReveal>
          <SectionReveal index={2} aria-label="Order details">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Order details</h2>
            <dl className="mt-2 space-y-1 text-sm text-slate-600 dark:text-slate-300">
              <div className="flex justify-between gap-4">
                <dt>Issued</dt>
                <dd className="font-medium text-slate-900 dark:text-white">{formatDate(issuedAt, true)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt>Payment method</dt>
                <dd className="font-medium text-slate-900 dark:text-white">{paymentMethodLabel(order.paymentMethod)}</dd>
              </div>
              {order.paymentReference && (
                <div className="flex justify-between gap-4">
                  <dt>Reference</dt>
                  <dd className="break-all font-medium text-slate-900 dark:text-white">{order.paymentReference}</dd>
                </div>
              )}
            </dl>
          </SectionReveal>
        </div>

        <div className="px-6 pb-10 sm:px-10">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="border-y border-slate-200 text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <tr>
                <th scope="col" className="py-3 font-semibold">Description</th>
                <th scope="col" className="py-3 text-right font-semibold">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              <tr>
                <td className="py-4">
                  <p className="font-medium text-slate-900 dark:text-white">{order.packageName}</p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Package purchase</p>
                </td>
                <td className="py-4 text-right font-medium text-slate-900 dark:text-white">
                  {formatCurrency(order.amount, order.currency)}
                </td>
              </tr>
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-200 dark:border-slate-700">
                <th scope="row" className="py-4 text-right text-sm font-semibold text-slate-900 dark:text-white">
                  Total
                </th>
                <td className="py-4 text-right text-lg font-bold text-slate-900 dark:text-white">
                  {formatCurrency(order.amount, order.currency)}
                </td>
              </tr>
            </tfoot>
          </table>
          <p className="mt-8 border-t border-slate-200 pt-5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            Thank you for your purchase. Questions about this invoice can be sent to {business.email}.
          </p>
        </div>
      </Card>
    </div>
  );
}
