/** A bare page for printing: the invoice, or the packing slip that goes on the parcel. */
import { useQuery } from '@tanstack/react-query';
import { useParams, useSearchParams } from 'react-router-dom';
import { Printer } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { ErrorState, PageLoading } from '@/components/ui/States';
import { errorMessage } from '@/services/errors';
import { shopOrderService } from '@/services/shopOrderService';
import { formatCurrency, formatDate } from '@/utils/format';
import { paymentMethodLabel } from '@/utils/payment';

export default function ProductOrderPrintPage() {
  const { id = '' } = useParams<{ id: string }>();
  const [params] = useSearchParams();
  const slip = params.get('doc') === 'slip';
  const query = useQuery({ queryKey: ['admin', 'product-orders', 'print', id], queryFn: () => shopOrderService.adminGet(id) });

  if (query.isLoading) return <PageLoading label="Preparing the page…" />;
  const order = query.data;
  if (!order) return <ErrorState message={errorMessage(query.error)} />;
  const money = (value: number) => formatCurrency(value, order.currency);

  // Printed paper is white, whatever theme the screen uses.
  return (
    <div className="min-h-screen bg-white p-6 text-black print:p-0">
      <div className="mx-auto max-w-2xl">
        <div className="mb-6 flex justify-end print:hidden">
          <Button onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> Print
          </Button>
        </div>
        <header className="flex items-start justify-between border-b-2 border-black pb-3">
          <div>
            <p className="text-2xl font-bold">SkillsTree</p>
            <p className="text-sm">{slip ? 'Packing slip' : 'Invoice'}</p>
          </div>
          <div className="text-right text-sm">
            <p className="font-mono text-lg font-bold">{order.number}</p>
            <p>{formatDate(order.createdAt)}</p>
          </div>
        </header>

        <section className="mt-4">
          <p className="text-xs font-semibold uppercase">{slip ? 'Deliver to' : 'Billed to'}</p>
          <p className={slip ? 'text-xl font-bold' : 'font-semibold'}>{order.customerName}</p>
          <p className={slip ? 'text-lg' : 'text-sm'}>{order.address}</p>
          <p className={slip ? 'text-lg font-semibold' : 'text-sm'}>{order.city}</p>
          <p className={slip ? 'text-lg' : 'text-sm'}>{order.phone}</p>
        </section>

        <table className="mt-6 w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-black">
              <th className="py-2">Item</th>
              <th className="py-2 text-right">Qty</th>
              {!slip && <th className="py-2 text-right">Price</th>}
              {!slip && <th className="py-2 text-right">Amount</th>}
            </tr>
          </thead>
          <tbody>
            {order.items.map((line) => (
              <tr key={line.name} className="border-b border-gray-300">
                <td className="py-2">{line.name}</td>
                <td className="py-2 text-right">{line.quantity}</td>
                {!slip && <td className="py-2 text-right">{money(line.unitPrice)}</td>}
                {!slip && <td className="py-2 text-right">{money(line.unitPrice * line.quantity)}</td>}
              </tr>
            ))}
          </tbody>
        </table>

        {slip ? (
          <p className="mt-6 text-sm font-semibold">Already paid. Do not collect cash.</p>
        ) : (
          <>
            <dl className="ml-auto mt-4 w-64 space-y-1 text-sm">
              <div className="flex justify-between">
                <dt>Delivery</dt>
                <dd>{money(order.deliveryFee)}</dd>
              </div>
              <div className="flex justify-between border-t border-black pt-1 text-base font-bold">
                <dt>Total</dt>
                <dd>{money(order.total)}</dd>
              </div>
            </dl>
            <p className="mt-6 text-sm">
              Paid by {paymentMethodLabel(order.paymentMethod)}, reference {order.paymentReference}.
              {order.status === 'pending' && ' Payment not yet verified.'}
              {['rejected', 'cancelled', 'returned'].includes(order.status) && ` This order was ${order.status}.`}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
