import { useQuery } from '@tanstack/react-query';
import { affiliateService } from '@/services/affiliateService';
import { errorMessage } from '@/services/errors';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { PageHeader } from '@/components/ui/Misc';
import { ErrorState } from '@/components/ui/States';
import type { LeaderboardEntry } from '@/types';
import { formatCurrency } from '@/utils/format';

/** Top affiliates by the value of paid orders they referred. */
export default function LeaderboardPage() {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['affiliate', 'leaderboard'],
    queryFn: affiliateService.leaderboard,
  });

  const columns: Column<LeaderboardEntry>[] = [
    { key: 'position', header: '#', cell: (row) => <span className="font-semibold">{row.position}</span> },
    {
      key: 'name',
      header: 'Affiliate',
      cell: (row) => (
        <span className={row.isYou ? 'font-bold text-brand-700 dark:text-brand-300' : undefined}>
          {row.name}
          {row.isYou && ' (you)'}
        </span>
      ),
    },
    { key: 'rank', header: 'Rank', cell: (row) => row.rankName ?? 'Unranked', hiddenOnMobile: true },
    { key: 'sales', header: 'Sales', cell: (row) => formatCurrency(row.totalSales, 'PKR') },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Leaderboard" description="The top 20 affiliates by the value of paid orders they referred." />
      <Card>
        <CardHeader title="Top affiliates" description="Only approved affiliates with at least one paid sale are listed." />
        <CardBody>
          {isError ? (
            <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} />
          ) : (
            <DataTable
              columns={columns}
              data={data ?? []}
              rowKey={(row) => String(row.position)}
              isLoading={isLoading}
              caption="Affiliate leaderboard"
              emptyTitle="No sales yet"
              emptyDescription="The leaderboard fills up as referred orders are paid."
            />
          )}
        </CardBody>
      </Card>
    </div>
  );
}
