import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ArrowLeft, Eye, Info } from 'lucide-react';
import { affiliateService } from '@/services/affiliateService';
import { errorMessage } from '@/services/errors';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { Modal } from '@/components/ui/Modal';
import { Pagination } from '@/components/ui/Pagination';
import { InfoNote, PageHeader, SearchInput } from '@/components/ui/Misc';
import { StatusBadge } from '@/components/ui/Badge';
import { Tabs, type TabItem } from '@/components/ui/Tabs';
import { ErrorState } from '@/components/ui/States';
import { useDebounce } from '@/hooks/useDebounce';
import type { Referral, ReferralStatus } from '@/types';
import { formatCurrency, formatDate } from '@/utils/format';

type StatusFilter = ReferralStatus | 'all';
type Row = Referral & { serial: number };
const PAGE_SIZE = 10;

const verification = (row: Referral) => <StatusBadge status={row.buyerVerified ? 'verified' : 'unverified'} />;
const joined = (row: Referral) => (row.buyerJoinedAt ? formatDate(row.buyerJoinedAt, true) : '—');

/** The people who bought a package through the affiliate's link. */
export default function ReferralsPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [viewing, setViewing] = useState<Referral | null>(null);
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

  const rows: Row[] = (data?.items ?? []).map((item, index) => ({
    ...item,
    serial: ((data?.page ?? page) - 1) * (data?.pageSize ?? PAGE_SIZE) + index + 1,
  }));

  const tabs: TabItem<StatusFilter>[] = [
    { id: 'all', label: 'All' },
    { id: 'pending', label: 'Pending' },
    { id: 'approved', label: 'Approved' },
    { id: 'paid', label: 'Paid' },
    { id: 'refunded', label: 'Refunded' },
  ];

  const columns: Column<Row>[] = [
    { key: 'serial', header: 'Sr. No', cell: (row) => row.serial, hiddenOnMobile: true },
    {
      key: 'name',
      header: 'Name',
      cell: (row) => <span className="font-medium text-slate-900 dark:text-white">{row.buyerName || '—'}</span>,
    },
    { key: 'email', header: 'Email', cell: (row) => row.buyerEmail || '—' },
    { key: 'joined', header: 'Joined at', cell: joined, hiddenOnMobile: true },
    { key: 'verified', header: 'Status', cell: verification },
    { key: 'package', header: 'Package / Course', cell: (row) => row.packageName },
    {
      key: 'code',
      header: 'Referral code',
      cell: (row) => <span className="font-mono text-xs font-semibold">{row.code}</span>,
      hiddenOnMobile: true,
    },
    {
      key: 'action',
      header: 'Action',
      cell: (row) => (
        <Button variant="outline" size="sm" onClick={() => setViewing(row)} aria-label={`View ${row.buyerName ?? 'referral'}`}>
          <Eye className="h-3.5 w-3.5" /> View
        </Button>
      ),
    },
  ];

  const details: Array<[string, React.ReactNode]> = viewing
    ? [
        ['Name', viewing.buyerName || '—'],
        ['Email', viewing.buyerEmail || '—'],
        ['Joined at', joined(viewing)],
        ['Account', verification(viewing)],
        ['Package / Course', viewing.packageName],
        ['Purchased on', formatDate(viewing.date, true)],
        ['Order amount', formatCurrency(viewing.orderAmount, viewing.currency)],
        ['Your commission', formatCurrency(viewing.commission, viewing.currency)],
        ['Commission status', <StatusBadge key="status" status={viewing.status} />],
        ['Referral code', viewing.code],
        ['Order ID', viewing.orderId],
      ]
    : [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Affiliate program"
        title="My Affiliates"
        description="Everyone who bought a package through your referral link."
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
        <CardHeader title="Your referred members" description="Filter by commission status, or search for a person." />
        <CardBody className="space-y-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <Tabs tabs={tabs} value={status} onChange={setStatus} />
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search name, email or referral code…"
              className="w-full lg:w-80"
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
                data={rows}
                rowKey={(row) => row.id}
                isLoading={isLoading}
                caption="Referred members"
                emptyTitle={status === 'all' && !search ? 'No referrals yet' : 'No matching referrals'}
                emptyDescription={
                  status === 'all' && !search
                    ? 'Share your referral link from the dashboard. Buyers will appear here.'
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

      <Modal open={Boolean(viewing)} onClose={() => setViewing(null)} title="Referral details">
        <dl className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
          {details.map(([label, value]) => (
            <div key={label} className="flex items-start justify-between gap-4 py-2.5">
              <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
              <dd className="min-w-0 break-all text-right font-medium text-slate-900 dark:text-white">{value}</dd>
            </div>
          ))}
        </dl>
      </Modal>
    </div>
  );
}
