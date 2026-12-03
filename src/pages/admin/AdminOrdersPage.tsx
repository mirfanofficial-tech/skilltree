/**
 * Admin order management: review purchases, verify manual payments and handle refunds.
 */
import { useMemo, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, Eye } from 'lucide-react';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { CopyButton, InfoNote, PageHeader, SearchInput } from '@/components/ui/Misc';
import { Modal } from '@/components/ui/Modal';
import { Pagination } from '@/components/ui/Pagination';
import { ErrorState } from '@/components/ui/States';
import { Tabs, type TabItem } from '@/components/ui/Tabs';
import { useDebounce } from '@/hooks/useDebounce';
import { adminService } from '@/services/adminService';
import { errorMessage } from '@/services/errors';
import type { Order, OrderStatus } from '@/types';
import { formatCurrency, formatDate } from '@/utils/format';
import { isManualPaymentMethod, paymentMethodLabel } from '@/utils/payment';
import { notify } from '@/utils/toast';

type StatusFilter = OrderStatus | 'all';
type OrderAction = 'approve' | 'refund' | 'reject';

interface PendingAction {
  order: Order;
  action: OrderAction;
}

const PAGE_SIZE = 10;

const statusTabs: TabItem<StatusFilter>[] = [
  { id: 'all', label: 'All' },
  { id: 'pending', label: 'Pending' },
  { id: 'approved', label: 'Approved' },
  { id: 'paid', label: 'Paid' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'refunded', label: 'Refunded' },
];

const actionLabels: Record<OrderAction, string> = {
  approve: 'Order approved',
  refund: 'Order refunded',
  reject: 'Order rejected',
};

function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="mt-1 break-words text-sm text-slate-800 dark:text-slate-100">{children}</dd>
    </div>
  );
}

export default function AdminOrdersPage() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [selected, setSelected] = useState<Order | null>(null);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const debouncedSearch = useDebounce(search);

  const ordersQuery = useQuery({
    queryKey: ['admin', 'orders', { page, pageSize: PAGE_SIZE, search: debouncedSearch, status }],
    queryFn: () =>
      adminService.orders({
        page,
        pageSize: PAGE_SIZE,
        search: debouncedSearch || undefined,
        status: status === 'all' ? undefined : status,
      }),
  });

  // Customer names are not part of an Order, so resolve them from one bounded user lookup.
  const usersQuery = useQuery({
    queryKey: ['admin', 'users', 'names'],
    queryFn: () => adminService.users({ pageSize: 100 }),
    staleTime: 5 * 60_000,
  });

  const customerNames = useMemo(
    () => new Map((usersQuery.data?.items ?? []).map((user) => [user.id, user.name])),
    [usersQuery.data],
  );

  const actionMutation = useMutation({
    mutationFn: ({ id, action, notes }: { id: string; action: OrderAction; notes?: string }) =>
      adminService.orderAction(id, action, notes),
    onSuccess: (updated, variables) => {
      notify.success(actionLabels[variables.action]);
      // Order changes also touch referrals, affiliate earnings, enrollments and the audit log.
      void queryClient.invalidateQueries({ queryKey: ['admin'] });
      setSelected(updated);
      setPending(null);
    },
    onError: (error) => notify.error(errorMessage(error)),
  });

  const requestAction = (order: Order, action: OrderAction) => {
    if (action === 'approve') {
      actionMutation.mutate({ id: order.id, action });
      return;
    }
    setPending({ order, action });
  };

  const confirmAction = () => {
    if (!pending) return;
    actionMutation.mutate({ id: pending.order.id, action: pending.action });
  };

  const columns: Column<Order>[] = [
    {
      key: 'number',
      header: 'Order',
      cell: (order) => (
        <button
          type="button"
          onClick={() => setSelected(order)}
          className="rounded-lg text-left font-medium text-brand-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:text-brand-300"
          aria-label={`View order ${order.number}`}
        >
          {order.number}
          <span className="mt-0.5 block text-xs font-normal text-slate-400 dark:text-slate-500">{order.id}</span>
        </button>
      ),
    },
    {
      key: 'customer',
      header: 'Customer',
      cell: (order) => customerNames.get(order.userId) ?? order.userId,
    },
    {
      key: 'package',
      header: 'Package',
      cell: (order) => (
        <span>
          <span className="block font-medium text-slate-800 dark:text-slate-100">{order.packageName}</span>
          {order.affiliateCode && (
            <span className="block text-xs text-slate-400 dark:text-slate-500">Ref {order.affiliateCode}</span>
          )}
        </span>
      ),
    },
    {
      key: 'amount',
      header: 'Amount',
      cell: (order) => <span className="whitespace-nowrap">{formatCurrency(order.amount, order.currency)}</span>,
    },
    {
      key: 'commission',
      header: 'Commission',
      cell: (order) => (
        <span className="whitespace-nowrap">{formatCurrency(order.commissionAmount, order.currency)}</span>
      ),
      hiddenOnMobile: true,
    },
    {
      key: 'status',
      header: 'Status',
      cell: (order) => <StatusBadge status={order.status} />,
    },
    {
      key: 'date',
      header: 'Date',
      cell: (order) => <span className="whitespace-nowrap">{formatDate(order.createdAt, true)}</span>,
      hiddenOnMobile: true,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administration"
        title="Orders"
        description="Approve manual payments, review payment details and manage refunds."
      />

      <Card>
        <CardHeader
          title="All orders"
          description={ordersQuery.data ? `${ordersQuery.data.total} order(s) found` : undefined}
          action={
            <SearchInput
              value={search}
              onChange={(value) => {
                setSearch(value);
                setPage(1);
              }}
              placeholder="Search order or package"
              className="w-full sm:w-72"
            />
          }
        />
        <CardBody className="space-y-5">
          <Tabs
            tabs={statusTabs}
            value={status}
            onChange={(value) => {
              setStatus(value);
              setPage(1);
            }}
          />

          {ordersQuery.isError ? (
            <ErrorState message={errorMessage(ordersQuery.error)} onRetry={() => void ordersQuery.refetch()} />
          ) : (
            <>
              <DataTable
                columns={columns}
                data={ordersQuery.data?.items ?? []}
                rowKey={(order) => order.id}
                isLoading={ordersQuery.isLoading}
                onRowClick={setSelected}
                caption="Orders"
                emptyTitle="No orders found"
                emptyDescription="Try a different search term or status filter."
              />
              <Pagination
                page={ordersQuery.data?.page ?? page}
                pageSize={ordersQuery.data?.pageSize ?? PAGE_SIZE}
                total={ordersQuery.data?.total ?? 0}
                onPageChange={setPage}
              />
            </>
          )}

          {usersQuery.isLoading && (
            <p className="text-xs text-slate-500 dark:text-slate-400" role="status">
              Loading customer names…
            </p>
          )}
          {usersQuery.isError && (
            <InfoNote tone="warning">Customer names could not be loaded; showing user IDs instead.</InfoNote>
          )}
        </CardBody>
      </Card>

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `Order ${selected.number}` : 'Order details'}
        description="Full payment and affiliate information"
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setSelected(null)}>
              Close
            </Button>
            {selected && isManualPaymentMethod(selected.paymentMethod) && selected.status === 'pending' && (
              <Button
                loading={actionMutation.isPending}
                onClick={() => requestAction(selected, 'approve')}
              >
                Approve {paymentMethodLabel(selected.paymentMethod)}
              </Button>
            )}
            {selected && selected.status !== 'refunded' && (
              <Button
                variant="outline"
                onClick={() => requestAction(selected, 'reject')}
              >
                Reject
              </Button>
            )}
            {selected && ['approved', 'paid'].includes(selected.status) && (
              <Button variant="danger" onClick={() => requestAction(selected, 'refund')}>
                Refund
              </Button>
            )}
          </>
        }
      >
        {selected && (
          <div className="space-y-5">
            <dl className="grid gap-5 sm:grid-cols-2">
              <DetailRow label="Status">
                <StatusBadge status={selected.status} />
              </DetailRow>
              <DetailRow label="Payment method">{paymentMethodLabel(selected.paymentMethod)}</DetailRow>
              <DetailRow label="Customer">{customerNames.get(selected.userId) ?? selected.userId}</DetailRow>
              <DetailRow label="Package">{selected.packageName}</DetailRow>
              <DetailRow label="Amount">{formatCurrency(selected.amount, selected.currency)}</DetailRow>
              <DetailRow label="Commission">
                {formatCurrency(selected.commissionAmount, selected.currency)}
              </DetailRow>
              <DetailRow label="Payment reference">
                {selected.paymentReference ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <code className="rounded bg-slate-100 px-2 py-0.5 text-xs dark:bg-slate-800">
                      {selected.paymentReference}
                    </code>
                    <CopyButton value={selected.paymentReference} label="Copy" />
                  </div>
                ) : (
                  '—'
                )}
              </DetailRow>
              <DetailRow label="Proof of payment">
                {selected.proofUrl ? (
                  <a
                    href={selected.proofUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-brand-600 hover:underline dark:text-brand-300"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /> View proof
                  </a>
                ) : (
                  '—'
                )}
              </DetailRow>
              <DetailRow label="Affiliate">
                {selected.affiliateCode ? (
                  <>
                    {selected.affiliateCode}
                    {selected.affiliateId && (
                      <span className="mt-0.5 block text-xs text-slate-400 dark:text-slate-500">
                        {selected.affiliateId}
                      </span>
                    )}
                  </>
                ) : (
                  '—'
                )}
              </DetailRow>
              <DetailRow label="Created">{formatDate(selected.createdAt, true)}</DetailRow>
              <DetailRow label="Last updated">{formatDate(selected.updatedAt, true)}</DetailRow>
              <DetailRow label="Order ID">
                <div className="flex flex-wrap items-center gap-2">
                  <code className="rounded bg-slate-100 px-2 py-0.5 text-xs dark:bg-slate-800">{selected.id}</code>
                  <CopyButton value={selected.id} label="Copy ID" />
                </div>
              </DetailRow>
            </dl>
            <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-950/50">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Notes</p>
              <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-200">
                {selected.notes || 'No notes provided.'}
              </p>
            </div>
            <p className="flex items-center gap-1.5 text-xs text-slate-400 dark:text-slate-500">
              <Eye className="h-3.5 w-3.5" aria-hidden="true" /> Click a table row to inspect another order.
            </p>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(pending)}
        title={pending?.action === 'refund' ? 'Refund this order?' : 'Reject this order?'}
        message={
          pending
            ? pending.action === 'refund'
              ? `Refund ${pending.order.number}? The purchase will be marked as refunded and affiliate commission reversed.`
              : `Reject ${pending.order.number}? This order will not grant course access.`
            : ''
        }
        confirmLabel={pending?.action === 'refund' ? 'Refund order' : 'Reject order'}
        tone="danger"
        loading={actionMutation.isPending}
        onConfirm={confirmAction}
        onCancel={() => setPending(null)}
      />
    </div>
  );
}
