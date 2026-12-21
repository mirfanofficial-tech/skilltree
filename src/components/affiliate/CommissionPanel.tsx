import { useQuery } from '@tanstack/react-query';
import { CalendarDays, CircleDollarSign, Clock3, Wallet } from 'lucide-react';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { StatusBadge } from '@/components/ui/Badge';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { StatCard } from '@/components/ui/Misc';
import { ErrorState, PageLoading } from '@/components/ui/States';
import { useCurrency } from '@/hooks/useCurrency';
import { affiliateService, type CommissionKind } from '@/services/affiliateService';
import { errorMessage } from '@/services/errors';
import type { Referral } from '@/types';
import { formatCurrency, formatDate } from '@/utils/format';

/** Earnings by period and status, plus the sales behind them, for one kind of commission. */
export function CommissionPanel({ kind }: { kind: CommissionKind }) {
  const currency = useCurrency();
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['affiliate', 'commissions', kind],
    queryFn: () => affiliateService.commissions(kind),
  });

  const columns: Column<Referral>[] = [
    { key: 'date', header: 'Date', cell: (row) => <span className="whitespace-nowrap">{formatDate(row.date)}</span> },
    { key: 'item', header: kind === 'product' ? 'Product' : 'Package', cell: (row) => row.packageName },
    {
      key: 'amount',
      header: 'Order amount',
      cell: (row) => formatCurrency(row.orderAmount, row.currency),
      hiddenOnMobile: true,
    },
    {
      key: 'commission',
      header: 'Commission',
      cell: (row) => (
        <span className="font-semibold text-emerald-600 dark:text-emerald-400">{formatCurrency(row.commission, row.currency)}</span>
      ),
    },
    { key: 'status', header: 'Status', cell: (row) => <StatusBadge status={row.status} /> },
  ];

  if (isLoading) return <PageLoading />;
  if (isError || !data) return <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} />;

  const periods = [
    ['Today', data.periods.today],
    ['Last 7 days', data.periods.last7Days],
    ['Last 30 days', data.periods.last30Days],
    ['Total earned', data.periods.total],
  ] as const;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {periods.map(([label, amount]) => (
          <StatCard key={label} label={label} value={formatCurrency(amount, currency)} icon={<CalendarDays className="h-5 w-5" />} tone="emerald" />
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Pending" value={formatCurrency(data.earnings.pending, currency)} icon={<Clock3 className="h-5 w-5" />} tone="amber" />
        <StatCard label="Approved" value={formatCurrency(data.earnings.approved, currency)} icon={<Wallet className="h-5 w-5" />} tone="emerald" />
        <StatCard label="Paid" value={formatCurrency(data.earnings.paid, currency)} icon={<CircleDollarSign className="h-5 w-5" />} />
      </div>
      <Card>
        <CardHeader
          title={kind === 'product' ? 'Product sales' : 'Package sales'}
          description="Every sale that earned you commission, newest first."
        />
        <CardBody>
          <DataTable
            columns={columns}
            data={data.items}
            rowKey={(row) => row.id}
            caption={kind === 'product' ? 'Product sales commission' : 'Package sales commission'}
            emptyTitle="No sales yet"
            emptyDescription={
              kind === 'product'
                ? 'Share a product from Sell Products and your commission shows up here.'
                : 'Share your referral link. Package sales show up here.'
            }
          />
        </CardBody>
      </Card>
    </div>
  );
}
