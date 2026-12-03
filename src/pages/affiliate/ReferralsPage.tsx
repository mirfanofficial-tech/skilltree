import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ArrowLeft, Info } from 'lucide-react';
import { affiliateService } from '@/services/affiliateService';
import { errorMessage } from '@/services/errors';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { Pagination } from '@/components/ui/Pagination';
import { InfoNote, PageHeader, SearchInput } from '@/components/ui/Misc';
import { StatusBadge } from '@/components/ui/Badge';
import { Tabs, type TabItem } from '@/components/ui/Tabs';
import { ErrorState } from '@/components/ui/States';
import { useDebounce } from '@/hooks/useDebounce';
import type { Referral, ReferralStatus } from '@/types';
import { formatCurrency, formatDate } from '@/utils/format';

type StatusFilter = ReferralStatus | 'all';
const PAGE_SIZE = 10;

/** Searchable, filterable list of purchases attributed to the affiliate's link. */
export default function ReferralsPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const debouncedSearch = useDebounce(search, 300);

  // A new filter always starts back at the first page.
  useEffect(() => setPage(1), [debouncedSearch, status]);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['affiliate', 'referrals', { page, pageSize: PAGE_SIZE, search: debouncedSearch, status }],
    queryFn: () =>
      affiliateService.referrals({
        page,
        pageSize: PAGE_SIZE,
        search: debouncedSearch || undefined,
        status: status === 'all' ? undefined : status,
      }),
  });

  const tabs: TabItem<StatusFilter>[] = [
    { id: 'all', label: 'All' },
    { id: 'pending', label: 'Pending' },
    { id: 'approved', label: 'Approved' },
    { id: 'paid', label: 'Paid' },
    { id: 'refunded', label: 'Refunded' },
  ];

  const columns: Column<Referral>[] = [
    {
      key: 'date',
      header: 'Date',
      cell: (row) => <span className="whitespace-nowrap">{formatDate(row.date)}</span>,
    },
    { key: 'package', header: 'Package', cell: (row) => row.packageName },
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
        <span className="font-semibold text-emerald-600 dark:text-emerald-400">
          {formatCurrency(row.commission, row.currency)}
        </span>
      ),
    },
    { key: 'status', header: 'Status', cell: (row) => <StatusBadge status={row.status} /> },
    {
      key: 'order',
      header: 'Order ID',
      cell: (row) => <span className="font-mono text-xs text-slate-500 dark:text-slate-400">{row.orderId}</span>,
      hiddenOnMobile: true,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Affiliate program"
        title="My Affiliates"
        description="Every package purchase made through your referral link, with its commission status."
        actions={
          <Link to="/affiliate">
            <Button variant="outline" size="sm">
              <ArrowLeft className="h-4 w-4" /> Dashboard
            </Button>
          </Link>
        }
      />

      <InfoNote tone="info">
        <p className="flex items-start gap-2 font-medium">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          Single-level commission: you earn only when someone buys a package through your link. Recruiting affiliates or
          members earns no reward.
        </p>
      </InfoNote>

      <Card>
        <CardHeader title="Referral activity" description="Filter by purchase status or search by package or code." />
        <CardBody className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <Tabs tabs={tabs} value={status} onChange={setStatus} />
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search package or code…"
              className="w-full sm:w-64"
            />
          </div>

          {isError ? (
            <ErrorState
              message={errorMessage(error)}
              onRetry={() => {
                void refetch();
              }}
            />
          ) : (
            <>
              <DataTable
                columns={columns}
                data={data?.items ?? []}
                rowKey={(row) => row.id}
                isLoading={isLoading}
                caption="Referral purchases"
                emptyTitle={status === 'all' && !search ? 'No referrals yet' : 'No matching referrals'}
                emptyDescription={
                  status === 'all' && !search
                    ? 'Share your referral link from the dashboard. Purchases will appear here.'
                    : 'Try a different search term or status filter.'
                }
              />
              {!isLoading && (
                <Pagination
                  page={data?.page ?? page}
                  pageSize={data?.pageSize ?? PAGE_SIZE}
                  total={data?.total ?? 0}
                  onPageChange={setPage}
                />
              )}
            </>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
