/** The order desk: check receipts, then confirm, ship, deliver or close product orders. */
import { useEffect, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, FileText, MessageCircle, Package, Search, TriangleAlert } from 'lucide-react';
import { OrderTimeline } from '@/components/shop/OrderTimeline';
import { Badge } from '@/components/ui/Badge';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Card, CardBody } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { Checkbox, FormField, Input, Textarea } from '@/components/ui/FormField';
import { InfoNote, PageHeader } from '@/components/ui/Misc';
import { Modal } from '@/components/ui/Modal';
import { Pagination } from '@/components/ui/Pagination';
import { ErrorState } from '@/components/ui/States';
import { Tabs } from '@/components/ui/Tabs';
import { errorMessage } from '@/services/errors';
import { shopOrderService } from '@/services/shopOrderService';
import type { ShopOrder, ShopOrderAction, ShopOrderStatus } from '@/types';
import { formatCurrency, formatDate } from '@/utils/format';
import { paymentMethodLabel } from '@/utils/payment';
import { ORDER_STATUS, orderSummary, whatsappLink } from '@/utils/shopOrder';
import { notify } from '@/utils/toast';

const PAGE_SIZE = 20;
type Action = ShopOrderAction['action'];

const ACTIONS: Record<ShopOrderStatus, Action[]> = {
  unpaid: ['reject'],
  pending: ['confirm', 'reject'],
  confirmed: ['ship', 'cancel'],
  shipped: ['deliver', 'return'],
  delivered: ['return'],
  rejected: [],
  cancelled: [],
  returned: [],
};

const ACTION_COPY: Record<Action, { button: string; done: string; explain: string }> = {
  confirm: { button: 'Confirm payment', done: 'Order confirmed.', explain: 'Check the money has arrived. Stock goes down.' },
  reject: { button: 'Reject', done: 'Order rejected.', explain: 'Use this if the payment cannot be verified.' },
  ship: { button: 'Mark shipped', done: 'Marked as shipped.', explain: 'Add the courier details so the customer can follow it.' },
  deliver: { button: 'Mark delivered', done: 'Marked as delivered.', explain: 'The customer has received the parcel.' },
  cancel: { button: 'Cancel order', done: 'Order cancelled.', explain: 'Stock is added back. Refund the customer yourself.' },
  return: { button: 'Record return', done: 'Return recorded.', explain: 'Refund the customer yourself.' },
};

const NEEDS_REASON: Action[] = ['reject', 'cancel', 'return'];

export default function AdminProductOrdersPage() {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<'all' | ShopOrderStatus>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<ShopOrder | null>(null);
  const [action, setAction] = useState<Action | null>(null);
  const [form, setForm] = useState({ note: '', courier: '', trackingNumber: '', restock: true });

  useEffect(() => setPage(1), [status, search]);

  const params = { status: status === 'all' ? '' : status, search: search.trim(), page, pageSize: PAGE_SIZE };
  const query = useQuery({
    queryKey: ['admin', 'product-orders', params],
    queryFn: () => shopOrderService.adminList(params),
    placeholderData: keepPreviousData,
  });
  const receipt = useQuery({
    queryKey: ['admin', 'product-orders', 'receipt', open?.id],
    queryFn: () => shopOrderService.receipt(open!.id),
    // Orders paid online have no receipt: the payment service confirmed them.
    enabled: Boolean(open) && open?.paymentMethod !== 'gateway',
  });

  const show = (order: ShopOrder | null) => {
    setOpen(order);
    setAction(null);
    setForm({ note: '', courier: '', trackingNumber: '', restock: true });
  };

  const act = useMutation({
    mutationFn: (input: ShopOrderAction) => shopOrderService.act(open!.id, input),
    onSuccess: (updated, input) => {
      notify.success(ACTION_COPY[input.action].done);
      show(updated);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'product-orders'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
      void queryClient.invalidateQueries({ queryKey: ['products'] });
    },
    onError: (error) => notify.error(errorMessage(error)),
  });

  const run = () => {
    if (!action) return;
    if (NEEDS_REASON.includes(action) && !form.note.trim()) {
      notify.error('Give the reason; the customer and the affiliate will see it.');
      return;
    }
    act.mutate({ action, ...form });
  };

  const counts = query.data?.counts ?? {};
  const everything = Object.values(counts).reduce((sum, value) => sum + (value ?? 0), 0);

  const columns: Column<ShopOrder>[] = [
    {
      key: 'number',
      header: 'Order',
      cell: (order) => (
        <span>
          <span className="block font-mono font-semibold">{order.number}</span>
          <span className="block text-xs text-slate-500">{formatDate(order.createdAt, true)}</span>
        </span>
      ),
    },
    {
      key: 'customer',
      header: 'Customer',
      cell: (order) => (
        <span>
          <span className="block font-medium">{order.customerName}</span>
          <span className="block text-xs text-slate-500">
            {order.phone} · {order.city}
          </span>
        </span>
      ),
    },
    {
      key: 'item',
      header: 'Item',
      hiddenOnMobile: true,
      cell: (order) => orderSummary(order),
    },
    { key: 'total', header: 'Total', cell: (order) => formatCurrency(order.total, order.currency) },
    {
      key: 'status',
      header: 'Status',
      cell: (order) => (
        <span className="flex flex-wrap items-center gap-1.5">
          <Badge variant={ORDER_STATUS[order.status].badge}>{ORDER_STATUS[order.status].label}</Badge>
          {order.warnings.length > 0 && (
            <span title={order.warnings.join(' ')} className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-400">
              <TriangleAlert className="h-3.5 w-3.5" aria-hidden="true" /> Check
            </span>
          )}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '',
      cell: (order) => (
        <Button variant="outline" size="sm" onClick={() => show(order)} aria-label={`Open order ${order.number}`}>
          <Eye className="h-3.5 w-3.5" /> Open
        </Button>
      ),
    },
  ];

  const row = (label: string, value: string) =>
    value ? (
      <div className="flex justify-between gap-4">
        <dt className="shrink-0 text-slate-500">{label}</dt>
        <dd className="text-right font-medium">{value}</dd>
      </div>
    ) : null;

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Administration" title="Product orders" description="Check each payment receipt, then follow the order to delivery." />

      <Tabs
        value={status}
        onChange={setStatus}
        tabs={[
          { id: 'all', label: 'All', count: everything },
          ...(Object.keys(ORDER_STATUS) as ShopOrderStatus[]).map((id) => ({
            id,
            label: ORDER_STATUS[id].label,
            count: counts[id] ?? 0,
          })),
        ]}
      />

      <Card>
        <CardBody className="space-y-4">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <Input
              type="search"
              className="pl-10"
              value={search}
              maxLength={80}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Order number, name or phone"
              aria-label="Search orders"
            />
          </div>
          {query.isError ? (
            <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
          ) : (
            <>
              <DataTable
                columns={columns}
                data={query.data?.items ?? []}
                rowKey={(order) => order.id}
                isLoading={query.isLoading}
                caption="Product orders"
                emptyTitle="No orders here"
                emptyDescription="Orders placed in the shop appear in this list."
              />
              <Pagination page={page} pageSize={PAGE_SIZE} total={query.data?.total ?? 0} onPageChange={setPage} />
            </>
          )}
        </CardBody>
      </Card>

      <Modal open={Boolean(open)} onClose={() => show(null)} size="xl" title={open ? `Order ${open.number}` : ''}>
        {open && (
          <div>
            {open.warnings.length > 0 && (
              <InfoNote tone="warning">
                <p className="font-semibold">Check before you act</p>
                <ul className="list-disc pl-4">
                  {open.warnings.map((text) => (
                    <li key={text}>{text}</li>
                  ))}
                </ul>
              </InfoNote>
            )}
            <div className={`grid gap-6 md:grid-cols-2 ${open.warnings.length ? 'mt-4' : ''}`}>
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={ORDER_STATUS[open.status].badge}>{ORDER_STATUS[open.status].label}</Badge>
                  <a href={whatsappLink(open)} target="_blank" rel="noreferrer" className={buttonClasses('outline', 'sm')}>
                    <MessageCircle className="h-3.5 w-3.5" /> WhatsApp customer
                  </a>
                </div>
                <dl className="space-y-1 text-sm">
                  {row('Customer', open.customerName)}
                  {row('Phone', open.phone)}
                  {row('Email', open.email)}
                  {row('Address', `${open.address}, ${open.city}`)}
                  {row('Customer note', open.note)}
                </dl>
                <dl className="space-y-1 border-t border-slate-200 pt-3 text-sm dark:border-slate-700">
                  {open.items.map((line) => (
                    <div key={line.name} className="flex justify-between gap-4">
                      <dt className="min-w-0 text-slate-500">{line.name}</dt>
                      <dd className="shrink-0 text-right font-medium">
                        {line.quantity} × {formatCurrency(line.unitPrice, open.currency)}
                      </dd>
                    </div>
                  ))}
                  {row('Delivery', formatCurrency(open.deliveryFee, open.currency))}
                  {row('Total', formatCurrency(open.total, open.currency))}
                  {row('Paid by', paymentMethodLabel(open.paymentMethod))}
                  {row('Reference', open.paymentReference)}
                  {row('Affiliate', open.affiliate ? `${open.affiliate.name} (${open.affiliate.code})` : 'None')}
                  {open.affiliate && row('Commission', formatCurrency(open.commissionAmount, open.currency))}
                  {row('Courier', open.courier)}
                  {row('Tracking number', open.trackingNumber)}
                  {row('Reason', open.statusNote)}
                </dl>
                <div className="flex flex-wrap gap-2">
                  <a href={`/print/product-orders/${open.id}?doc=invoice`} target="_blank" rel="noreferrer" className={buttonClasses('outline', 'sm')}>
                    <FileText className="h-3.5 w-3.5" /> Invoice
                  </a>
                  <a href={`/print/product-orders/${open.id}?doc=slip`} target="_blank" rel="noreferrer" className={buttonClasses('outline', 'sm')}>
                    <Package className="h-3.5 w-3.5" /> Packing slip
                  </a>
                </div>
                <OrderTimeline order={open} />
              </div>

              <div>
                <p className="mb-2 text-sm font-semibold">Payment receipt</p>
                {open.paymentMethod === 'gateway' ? (
                  <InfoNote tone="info">
                    {open.status === 'unpaid'
                      ? 'Online payment started and not paid yet. The order is confirmed by itself when the payment arrives. Reject it if the customer gave up.'
                      : 'Paid online. The payment service confirmed this payment, so there is no receipt to check.'}
                  </InfoNote>
                ) : receipt.isLoading ? (
                  <p className="text-sm text-slate-500">Loading…</p>
                ) : receipt.data ? (
                  <img src={receipt.data.image} alt="Payment receipt" className="max-h-[28rem] w-full rounded-xl border border-slate-200 object-contain dark:border-slate-700" />
                ) : (
                  <InfoNote tone="warning">{errorMessage(receipt.error)}</InfoNote>
                )}
              </div>
            </div>

            {ACTIONS[open.status].length > 0 && (
              <div className="mt-6 space-y-3 border-t border-slate-200 pt-4 dark:border-slate-700">
                <div className="flex flex-wrap gap-2">
                  {ACTIONS[open.status].map((name) => (
                    <Button key={name} variant={action === name ? 'primary' : 'outline'} size="sm" onClick={() => setAction(name)}>
                      {ACTION_COPY[name].button}
                    </Button>
                  ))}
                </div>
                {action && (
                  <div className="space-y-3 rounded-xl bg-slate-100 p-4 dark:bg-slate-800/60">
                    <p className="text-sm">{ACTION_COPY[action].explain}</p>
                    {action === 'ship' && (
                      <div className="grid gap-3 sm:grid-cols-2">
                        <FormField label="Courier" htmlFor="ship-courier">
                          <Input id="ship-courier" value={form.courier} maxLength={80} onChange={(e) => setForm({ ...form, courier: e.target.value })} />
                        </FormField>
                        <FormField label="Tracking number" htmlFor="ship-tracking">
                          <Input id="ship-tracking" value={form.trackingNumber} maxLength={80} onChange={(e) => setForm({ ...form, trackingNumber: e.target.value })} />
                        </FormField>
                      </div>
                    )}
                    {NEEDS_REASON.includes(action) && (
                      <FormField label="Reason (the customer and the affiliate see this)" htmlFor="action-note" required>
                        <Textarea id="action-note" rows={2} maxLength={500} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
                      </FormField>
                    )}
                    {action === 'return' && (
                      <Checkbox label="Add the items back to stock (leave unticked if damaged)" checked={form.restock} onChange={(e) => setForm({ ...form, restock: e.target.checked })} />
                    )}
                    <Button size="sm" onClick={run} loading={act.isPending}>
                      Yes, {ACTION_COPY[action].button.toLowerCase()}
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
