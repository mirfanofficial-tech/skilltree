import { useQuery } from '@tanstack/react-query';
import { CircleDollarSign, Clock3, Wallet } from 'lucide-react';
import { affiliateService } from '@/services/affiliateService';
import { catalogService } from '@/services/catalogService';
import { errorMessage } from '@/services/errors';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { PageHeader, StatCard } from '@/components/ui/Misc';
import { ErrorState, PageLoading } from '@/components/ui/States';
import { useCurrency } from '@/hooks/useCurrency';
import type { Package } from '@/types';
import { formatCurrency } from '@/utils/format';

/** Earnings by status and what each package pays per referred sale. */
export default function CommissionPage() {
  const me = useQuery({ queryKey: ['affiliate', 'me'], queryFn: affiliateService.me });
  const packages = useQuery({
    queryKey: ['packages', 'commission'],
    queryFn: () => catalogService.packages({ pageSize: 100 }),
  });
  const rows = packages.data?.items ?? [];
  const currency = useCurrency();
  const earnings = me.data?.earnings ?? { pending: 0, approved: 0, paid: 0, total: 0 };

  const columns: Column<Package>[] = [
    { key: 'name', header: 'Package', cell: (row) => row.name },
    { key: 'price', header: 'Price', cell: (row) => formatCurrency(row.price, row.currency) },
    { key: 'rate', header: 'Rate', cell: (row) => `${row.commissionPercent}%`, hiddenOnMobile: true },
    {
      key: 'earn',
      header: 'You earn per sale',
      cell: (row) => (
        <span className="font-semibold text-emerald-600 dark:text-emerald-400">
          {formatCurrency((row.price * row.commissionPercent) / 100, row.currency)}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Commission" description="Your earnings and the commission each package pays on a referred sale." />
      {me.isLoading || packages.isLoading ? (
        <PageLoading />
      ) : me.isError ? (
        <ErrorState message={errorMessage(me.error)} onRetry={() => void me.refetch()} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard label="Pending" value={formatCurrency(earnings.pending, currency)} icon={<Clock3 className="h-5 w-5" />} tone="amber" />
          <StatCard label="Approved" value={formatCurrency(earnings.approved, currency)} icon={<Wallet className="h-5 w-5" />} tone="emerald" />
          <StatCard
            label="Paid"
            value={formatCurrency(earnings.paid, currency)}
            subtext={`Lifetime total ${formatCurrency(earnings.total, currency)}`}
            icon={<CircleDollarSign className="h-5 w-5" />}
          />
        </div>
      )}
      <Card>
        <CardHeader title="Commission rates" description="Set per package by the administrator." />
        <CardBody>
          {packages.isError ? (
            <ErrorState message={errorMessage(packages.error)} onRetry={() => void packages.refetch()} />
          ) : (
            <DataTable
              columns={columns}
              data={rows}
              rowKey={(row) => row.id}
              isLoading={packages.isLoading}
              caption="Commission by package"
              emptyTitle="No packages available"
            />
          )}
        </CardBody>
      </Card>
    </div>
  );
}
