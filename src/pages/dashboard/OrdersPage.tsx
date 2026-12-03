import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FileText, Receipt } from 'lucide-react';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { Select } from '@/components/ui/FormField';
import { Modal } from '@/components/ui/Modal';
import { PageHeader, SearchInput } from '@/components/ui/Misc';
import { Pagination } from '@/components/ui/Pagination';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { Tabs, type TabItem } from '@/components/ui/Tabs';
import { useDebounce } from '@/hooks/useDebounce';
import { orderService } from '@/services/orderService';
import type { Order, OrderStatus } from '@/types';
import { formatCurrency, formatDate, titleCase } from '@/utils/format';
import { paymentMethodLabel } from '@/utils/payment';

type OrdersTab = 'orders' | 'invoices';
const tabs: TabItem<OrdersTab>[] = [
  { id: 'orders', label: 'Orders' },
  { id: 'invoices', label: 'Invoices' },
];
const statuses: OrderStatus[] = ['pending', 'approved', 'paid', 'rejected', 'refunded'];

/** Order history with invoice shortcut and a detail dialog. */
export default function OrdersPage() {
  const [tab, setTab] = useState<OrdersTab>('orders');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<OrderStatus | 'all'>('all');
  const [selected, setSelected] = useState<Order | null>(null);
  const debouncedSearch = useDebounce(search, 250);

  const ordersQuery = useQuery({
    queryKey: ['orders', page, debouncedSearch, status],
    queryFn: () =>
      orderService.list({
        page,
        pageSize: 10,
        search: debouncedSearch || undefined,
        status: status === 'all' ? undefined : status,
      }),
  });

  const orders = ordersQuery.data?.items ?? [];
  const total = ordersQuery.data?.total ?? 0;

  const orderColumns: Column<Order>[] = [
    {
      key: 'number',
      header: 'Order',
      cell: (order) => (
        <span className="font-semibold text-slate-900 dark:text-white">{order.number}</span>
      ),
    },
    { key: 'package', header: 'Package', cell: (order) => order.packageName },
    {
      key: 'date',
      header: 'Date',
      cell: (order) => formatDate(order.createdAt),
      hiddenOnMobile: true,
    },
    {
      key: 'amount',
      header: 'Amount',
      cell: (order) => formatCurrency(order.amount, order.currency),
    },
    { key: 'status', header: 'Status', cell: (order) => <StatusBadge status={order.status} /> },
    {
      key: 'details',
      header: <span className="sr-only">Actions</span>,
      cell: (order) => (
        <Button variant="ghost" size="sm" onClick={() => setSelected(order)}>
          Details
        </Button>
      ),
    },
  ];

  const invoiceColumns: Column<Order>[] = [
    {
      key: 'number',
      header: 'Invoice for',
      cell: (order) => (
        <span className="font-semibold text-slate-900 dark:text-white">{order.number}</span>
      ),
    },
    { key: 'package', header: 'Package', cell: (order) => order.packageName },
    {
      key: 'date',
      header: 'Issued',
      cell: (order) => formatDate(order.createdAt),
      hiddenOnMobile: true,
    },
    {
      key: 'amount',
      header: 'Total',
      cell: (order) => formatCurrency(order.amount, order.currency),
    },
    {
      key: 'open',
      header: <span className="sr-only">Open invoice</span>,
      cell: (order) => (
        <Link to={`/orders/${order.id}/invoice`}>
          <Button variant="outline" size="sm">
            <FileText className="h-3.5 w-3.5" aria-hidden="true" /> View invoice
          </Button>
        </Link>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Account"
        title="Orders & invoices"
        description="Review your purchases, payment status and printable invoices."
      />

      <Card>
        <CardHeader title="Purchase history" description="All orders placed with your account." />
        <CardBody className="space-y-5">
          <Tabs
            tabs={tabs.map((item) => ({
              ...item,
              count: ordersQuery.isLoading ? undefined : total,
            }))}
            value={tab}
            onChange={setTab}
          />

          <div className="flex flex-col gap-3 sm:flex-row">
            <SearchInput
              value={search}
              onChange={(value) => {
                setSearch(value);
                setPage(1);
              }}
              placeholder="Search orders…"
              className="w-full sm:max-w-xs"
            />
            <Select
              value={status}
              onChange={(event) => {
                setStatus(event.target.value as OrderStatus | 'all');
                setPage(1);
              }}
              aria-label="Filter by status"
              className="sm:w-48"
            >
              <option value="all">All statuses</option>
              {statuses.map((option) => (
                <option key={option} value={option}>
                  {titleCase(option)}
                </option>
              ))}
            </Select>
          </div>

          {ordersQuery.isError ? (
            <ErrorState
              message={ordersQuery.error.message || 'We could not load your orders.'}
              onRetry={() => void ordersQuery.refetch()}
            />
          ) : tab === 'orders' ? (
            <DataTable
              columns={orderColumns}
              data={orders}
              rowKey={(order) => order.id}
              isLoading={ordersQuery.isLoading}
              caption="Your orders"
              emptyTitle="No orders found"
              emptyDescription="Try changing your filters, or browse packages to make a purchase."
              emptyAction={
                <Link to="/packages">
                  <Button size="sm">Browse packages</Button>
                </Link>
              }
            />
          ) : (
            <DataTable
              columns={invoiceColumns}
              data={orders}
              rowKey={(order) => order.id}
              isLoading={ordersQuery.isLoading}
              caption="Invoices for your orders"
              emptyTitle="No invoices found"
              emptyDescription="Invoices become available once you place an order."
              emptyAction={
                <Link to="/packages">
                  <Button size="sm">Browse packages</Button>
                </Link>
              }
            />
          )}

          {!ordersQuery.isError && (
            <Pagination page={page} pageSize={10} total={total} onPageChange={setPage} />
          )}
        </CardBody>
      </Card>

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={`Order ${selected?.number ?? ''}`}
        description="Full details of this purchase."
        footer={
          <>
            <Button variant="ghost" onClick={() => setSelected(null)}>
              Close
            </Button>
            {selected && (
              <>
                <Link to={`/orders/${selected.id}/status`}>
                  <Button variant="outline">Order status</Button>
                </Link>
                <Link to={`/orders/${selected.id}/invoice`}>
                  <Button variant="primary">Invoice</Button>
                </Link>
              </>
            )}
          </>
        }
      >
        {selected ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={selected.status} />
              <Badge variant="neutral">via {paymentMethodLabel(selected.paymentMethod)}</Badge>
            </div>
            <dl className="grid gap-4 sm:grid-cols-2">
              <Detail label="Package" value={selected.packageName} />
              <Detail label="Amount" value={formatCurrency(selected.amount, selected.currency)} />
              <Detail label="Placed on" value={formatDate(selected.createdAt, true)} />
              <Detail label="Last updated" value={formatDate(selected.updatedAt, true)} />
              <Detail label="Payment reference" value={selected.paymentReference || '—'} />
              <Detail label="Affiliate code" value={selected.affiliateCode || '—'} />
            </dl>
            {selected.notes && (
              <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                {selected.notes}
              </p>
            )}
            {selected.proofUrl && (
              <p className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                <Receipt className="h-4 w-4 text-brand-500" aria-hidden="true" /> Payment proof was submitted.
              </p>
            )}
          </div>
        ) : (
          <EmptyState title="No order selected" description="Choose an order to see its details." />
        )}
      </Modal>
    </div>
  );
}

/** Small inline label/value pair for the order dialog. */
function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="mt-1 break-words text-sm font-medium text-slate-900 dark:text-white">{value}</dd>
    </div>
  );
}
