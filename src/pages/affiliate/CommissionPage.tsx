import { useQuery } from '@tanstack/react-query';
import { CommissionPanel } from '@/components/affiliate/CommissionPanel';
import { catalogService } from '@/services/catalogService';
import { errorMessage } from '@/services/errors';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { PageHeader } from '@/components/ui/Misc';
import { ErrorState } from '@/components/ui/States';
import type { Package } from '@/types';
import { formatCurrency } from '@/utils/format';

/** Earnings by status and what each package pays per referred sale. */
export default function CommissionPage() {
  const packages = useQuery({
    queryKey: ['packages', 'commission'],
    queryFn: () => catalogService.packages({ pageSize: 100 }),
  });
  const rows = packages.data?.items ?? [];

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
      <PageHeader title="Package commission" description="What you earned on package sales through your network, and the rate each package pays." />
      <CommissionPanel kind="package" />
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
