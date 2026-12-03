import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { affiliateService } from '@/services/affiliateService';
import { errorMessage } from '@/services/errors';
import { Avatar } from '@/components/Avatar';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { PageHeader } from '@/components/ui/Misc';
import { ErrorState } from '@/components/ui/States';
import { Tabs, type TabItem } from '@/components/ui/Tabs';
import { useCurrency } from '@/hooks/useCurrency';
import type { Leaderboard, LeaderboardEntry } from '@/types';
import { formatCurrency } from '@/utils/format';

const PERIODS: TabItem<keyof Leaderboard>[] = [
  { id: 'last7Days', label: 'Top 7 Days' },
  { id: 'last30Days', label: 'Top 30 Days' },
  { id: 'allTime', label: 'All Time' },
];

/** Top affiliates by the value of paid orders they referred, filtered by period. */
export default function LeaderboardPage() {
  const currency = useCurrency();
  const [period, setPeriod] = useState<keyof Leaderboard>('allTime');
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
        <span className="flex items-center gap-3">
          <Avatar name={row.name} url={row.avatarUrl} />
          <span className={row.isYou ? 'font-bold text-brand-700 dark:text-brand-300' : undefined}>
            {row.name}
            {row.isYou && ' (you)'}
          </span>
        </span>
      ),
    },
    { key: 'rank', header: 'Rank', cell: (row) => row.rankName ?? 'Unranked', hiddenOnMobile: true },
    { key: 'sales', header: 'Sales', cell: (row) => formatCurrency(row.totalSales, currency) },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Leaderboard" description="The top 20 affiliates by the value of paid orders they referred." />
      <Card>
        <CardHeader title="Top affiliates" description="Only approved affiliates with at least one paid sale are listed." />
        <CardBody className="space-y-4">
          <Tabs tabs={PERIODS} value={period} onChange={setPeriod} />
          {isError ? (
            <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} />
          ) : (
            <DataTable
              columns={columns}
              data={data?.[period] ?? []}
              rowKey={(row) => String(row.position)}
              isLoading={isLoading}
              caption="Affiliate leaderboard"
              emptyTitle="No sales in this period"
              emptyDescription="The leaderboard fills up as referred orders are paid."
            />
          )}
        </CardBody>
      </Card>
    </div>
  );
}
