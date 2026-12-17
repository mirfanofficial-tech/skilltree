import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { OrderTimeline } from '@/components/shop/OrderTimeline';
import { StarInput } from '@/components/shop/StarRating';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { FormField, Input, Textarea } from '@/components/ui/FormField';
import { InfoNote, PageHeader } from '@/components/ui/Misc';
import { errorMessage } from '@/services/errors';
import { shopOrderService } from '@/services/shopOrderService';
import type { OrderLine } from '@/types';
import { formatCurrency } from '@/utils/format';
import { ORDER_STATUS } from '@/utils/shopOrder';
import { notify } from '@/utils/toast';

/** Rate one product of a delivered order. */
function ReviewForm({
  line,
  orderNumber,
  phone,
  onDone,
}: {
  line: OrderLine;
  orderNumber: string;
  phone: string;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const send = useMutation({
    mutationFn: () =>
      shopOrderService.review({ orderNumber, phone, productId: line.productId ?? '', rating, comment: comment.trim() }),
    onSuccess: () => {
      notify.success('Thank you for your review.');
      void queryClient.invalidateQueries({ queryKey: ['products'] });
      onDone();
    },
    onError: (error) => notify.error(errorMessage(error)),
  });

  if (!line.productId) return null;
  if (line.reviewed) return <span className="text-xs font-medium text-brand-700">Reviewed, thank you</span>;
  if (!open) {
    return (
      <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>
        Rate this product
      </Button>
    );
  }
  return (
    <div className="mt-2 w-full space-y-3 rounded-2xl bg-ink-100/60 p-3 dark:bg-ink-800/50">
      <StarInput value={rating} onChange={setRating} label={`Your rating for ${line.name}`} />
      <Textarea
        rows={3}
        maxLength={1000}
        value={comment}
        onChange={(event) => setComment(event.target.value)}
        placeholder="What did you think? (optional)"
        aria-label={`Your review of ${line.name}`}
      />
      <div className="flex gap-2">
        <Button type="button" size="sm" disabled={rating === 0} loading={send.isPending} onClick={() => send.mutate()}>
          Send review
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

export default function TrackOrderPage() {
  const [params] = useSearchParams();
  const [number, setNumber] = useState(params.get('order') ?? '');
  const [phone, setPhone] = useState('');
  const track = useMutation({
    mutationFn: (entered: { number: string; phone: string }) => shopOrderService.track(entered.number, entered.phone),
  });
  const order = track.data;
  const pay = useMutation({
    mutationFn: (entered: { number: string; phone: string }) => shopOrderService.payAgain(entered.number, entered.phone),
    onSuccess: (result) => window.location.assign(result.checkoutUrl),
    onError: (error) => notify.error(errorMessage(error)),
  });
  // The details the order was found with, which the review must send too.
  const found = track.variables;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (number.trim() && phone.trim()) track.mutate({ number: number.trim(), phone: phone.trim() });
  };

  return (
    <div className="container-page max-w-2xl py-12">
      <PageHeader eyebrow="Shop" title="Track your order" description="Enter the order number and the phone you ordered with." />

      <Card className="mt-8">
        <CardBody>
          <form onSubmit={submit} className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <FormField label="Order number" htmlFor="track-number" required>
              <Input id="track-number" value={number} maxLength={20} placeholder="ST-XXXXXXXX" onChange={(e) => setNumber(e.target.value)} required />
            </FormField>
            <FormField label="Phone" htmlFor="track-phone" required>
              <Input id="track-phone" type="tel" value={phone} maxLength={32} placeholder="03XX XXXXXXX" onChange={(e) => setPhone(e.target.value)} required />
            </FormField>
            <Button type="submit" loading={track.isPending}>
              Track
            </Button>
          </form>
        </CardBody>
      </Card>

      {track.isError && (
        <div className="mt-6">
          <InfoNote tone="warning">{errorMessage(track.error)}</InfoNote>
        </div>
      )}

      {order && !track.isError && (
        <Card className="mt-6">
          <CardHeader title={order.number} description={`${order.quantity} ${order.quantity === 1 ? 'item' : 'items'}`} />
          <CardBody className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Badge variant={ORDER_STATUS[order.status].badge}>{ORDER_STATUS[order.status].label}</Badge>
              <p className="font-bold">{formatCurrency(order.total, order.currency)}</p>
            </div>
            <ul className="divide-y divide-ink-100 rounded-2xl border border-ink-200/70 dark:divide-ink-800 dark:border-ink-800">
              {order.items.map((line) => (
                <li key={line.name} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">{line.name}</p>
                    <p className="text-xs text-ink-500">
                      {line.quantity} × {formatCurrency(line.unitPrice, order.currency)}
                    </p>
                  </div>
                  {order.status === 'delivered' && found && (
                    <ReviewForm
                      line={line}
                      orderNumber={order.number}
                      phone={found.phone}
                      onDone={() => track.mutate(found)}
                    />
                  )}
                </li>
              ))}
            </ul>
            {order.status === 'unpaid' && found && (
              <div className="space-y-3 rounded-2xl bg-amber-50 p-4 dark:bg-amber-950/30">
                <p className="text-sm text-ink-700 dark:text-ink-200">
                  This order is waiting for its online payment. Your items are not set aside until you pay.
                </p>
                <Button type="button" loading={pay.isPending} onClick={() => pay.mutate(found)}>
                  Pay {formatCurrency(order.total, order.currency)} now
                </Button>
              </div>
            )}
            {order.statusNote && <InfoNote tone="warning">{order.statusNote}</InfoNote>}
            {order.courier || order.trackingNumber ? (
              <p className="text-sm text-ink-600 dark:text-ink-300">
                {order.courier && <>Courier: <strong>{order.courier}</strong>. </>}
                {order.trackingNumber && <>Tracking number: <strong>{order.trackingNumber}</strong></>}
              </p>
            ) : null}
            <OrderTimeline order={order} />
            <p className="text-xs text-ink-500">Delivering to {order.city}.</p>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
