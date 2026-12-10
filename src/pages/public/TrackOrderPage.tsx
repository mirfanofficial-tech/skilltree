import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { OrderTimeline } from '@/components/shop/OrderTimeline';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { FormField, Input } from '@/components/ui/FormField';
import { InfoNote, PageHeader } from '@/components/ui/Misc';
import { errorMessage } from '@/services/errors';
import { shopOrderService } from '@/services/shopOrderService';
import { formatCurrency } from '@/utils/format';
import { ORDER_STATUS } from '@/utils/shopOrder';

export default function TrackOrderPage() {
  const [params] = useSearchParams();
  const [number, setNumber] = useState(params.get('order') ?? '');
  const [phone, setPhone] = useState('');
  const track = useMutation({ mutationFn: () => shopOrderService.track(number.trim(), phone.trim()) });
  const order = track.data;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (number.trim() && phone.trim()) track.mutate();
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
          <CardHeader title={order.number} description={`${order.productName} × ${order.quantity}`} />
          <CardBody className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Badge variant={ORDER_STATUS[order.status].badge}>{ORDER_STATUS[order.status].label}</Badge>
              <p className="font-bold">{formatCurrency(order.total, order.currency)}</p>
            </div>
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
