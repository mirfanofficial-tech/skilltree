/**
 * Admin affiliate directory with per-affiliate referral inspection.
 */
import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { BadgeCheck, Trash2 } from 'lucide-react';
import { useDebounce } from '@/hooks/useDebounce';
import { SectionReveal } from '@/components/animation/SectionReveal';
import { StatusBadge, Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { CopyButton, InfoNote, PageHeader, SearchInput } from '@/components/ui/Misc';
import { Modal } from '@/components/ui/Modal';
import { Pagination } from '@/components/ui/Pagination';
import { ErrorState } from '@/components/ui/States';
import { Tabs, type TabItem } from '@/components/ui/Tabs';
import { adminService } from '@/services/adminService';
import { errorMessage } from '@/services/errors';
import type { AffiliateProfile, AffiliateStatus, Referral } from '@/types';
import { formatCurrency, formatDate, gradientFor, initials } from '@/utils/format';
import { notify } from '@/utils/toast';

type StatusFilter = AffiliateStatus | 'all';

interface StatusChange {
  affiliate: AffiliateProfile;
  status: AffiliateStatus;
}

const PAGE_SIZE = 10;
const REFERRAL_PAGE_SIZE = 20;

const statusTabs: TabItem<StatusFilter>[] = [
  { id: 'all', label: 'All' },
  { id: 'pending', label: 'Pending' },
  { id: 'approved', label: 'Approved' },
  { id: 'suspended', label: 'Suspended' },
];

function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="mt-1 break-words text-sm text-slate-800 dark:text-slate-100">{children}</dd>
    </div>
  );
}

export default function AdminAffiliatesPage() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [selected, setSelected] = useState<AffiliateProfile | null>(null);
  const [confirm, setConfirm] = useState<StatusChange | null>(null);
  const [approvingDue, setApprovingDue] = useState(false);
  const [removing, setRemoving] = useState<AffiliateProfile | null>(null);
  const debouncedSearch = useDebounce(search);
  const selectedId = selected?.id ?? '';

  const affiliatesQuery = useQuery({
    queryKey: ['admin', 'affiliates', { page, pageSize: PAGE_SIZE, search: debouncedSearch, status }],
    queryFn: () =>
      adminService.affiliates({
        page,
        pageSize: PAGE_SIZE,
        search: debouncedSearch || undefined,
        status: status === 'all' ? undefined : status,
      }),
  });

  // Only fetch referrals while the detail modal is open.
  const referralsQuery = useQuery({
    queryKey: ['admin', 'affiliate-referrals', selectedId],
    queryFn: () => adminService.affiliateReferrals(selectedId, { pageSize: REFERRAL_PAGE_SIZE }),
    enabled: Boolean(selectedId),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, nextStatus }: { id: string; nextStatus: AffiliateStatus }) =>
      adminService.setAffiliateStatus(id, nextStatus),
    onSuccess: (updated) => {
      notify.success(`Affiliate ${updated.status}.`);
      void queryClient.invalidateQueries({ queryKey: ['admin'] });
      setSelected(updated);
      setConfirm(null);
    },
    onError: (error) => notify.error(errorMessage(error)),
  });

  const removeMutation = useMutation({
    mutationFn: (affiliate: AffiliateProfile) => adminService.deleteAffiliate(affiliate.id),
    onSuccess: () => {
      notify.success('Affiliate account deleted.');
      void queryClient.invalidateQueries({ queryKey: ['admin'] });
      setRemoving(null);
      setSelected(null);
    },
    onError: (error) => {
      notify.error(errorMessage(error));
      setRemoving(null);
    },
  });

  const confirmStatusChange = () => {
    if (!confirm) return;
    statusMutation.mutate({ id: confirm.affiliate.id, nextStatus: confirm.status });
  };

  const columns: Column<AffiliateProfile>[] = [
    {
      key: 'affiliate',
      header: 'Affiliate',
      cell: (affiliate) => (
        <button
          type="button"
          onClick={() => setSelected(affiliate)}
          className="flex items-center gap-3 rounded-lg text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
          aria-label={`View affiliate ${affiliate.user.name}`}
        >
          <span
            className={clsx(
              'flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-xs font-bold text-white',
              gradientFor(affiliate.id),
            )}
          >
            {initials(affiliate.user.name) || '?'}
          </span>
          <span className="min-w-0">
            <span className="block truncate font-medium text-slate-900 dark:text-white">{affiliate.user.name}</span>
            <span className="block truncate text-xs text-slate-400 dark:text-slate-500">{affiliate.user.email}</span>
          </span>
        </button>
      ),
    },
    {
      key: 'code',
      header: 'Code',
      cell: (affiliate) => (
        <code className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold dark:bg-slate-800">
          {affiliate.code}
        </code>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (affiliate) => <StatusBadge status={affiliate.status} />,
    },
    {
      key: 'rank',
      header: 'Rank',
      cell: (affiliate) =>
        affiliate.rank ? (
          <Badge variant="brand">{affiliate.rank.name}</Badge>
        ) : (
          <span className="text-xs text-slate-400 dark:text-slate-500">Unranked</span>
        ),
      hiddenOnMobile: true,
    },
    {
      key: 'referrals',
      header: 'Referrals',
      cell: (affiliate) => affiliate.referralsCount,
    },
    {
      key: 'earnings',
      header: 'Earnings',
      cell: (affiliate) => (
        <span className="whitespace-nowrap font-medium">{formatCurrency(affiliate.earnings.total)}</span>
      ),
    },
    {
      key: 'clicks',
      header: 'Clicks',
      cell: (affiliate) => affiliate.clicks.toLocaleString(),
      hiddenOnMobile: true,
    },
  ];

  const referralColumns: Column<Referral>[] = [
    {
      key: 'date',
      header: 'Date',
      cell: (referral) => <span className="whitespace-nowrap">{formatDate(referral.date)}</span>,
    },
    {
      key: 'package',
      header: 'Package',
      cell: (referral) => referral.packageName,
    },
    {
      key: 'amount',
      header: 'Order',
      cell: (referral) => formatCurrency(referral.orderAmount, referral.currency),
      hiddenOnMobile: true,
    },
    {
      key: 'commission',
      header: 'Commission',
      cell: (referral) => (
        <span className="whitespace-nowrap font-medium">{formatCurrency(referral.commission, referral.currency)}</span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (referral) => <StatusBadge status={referral.status} />,
    },
  ];

  const approveDue = useMutation({
    mutationFn: adminService.approveDueCommissions,
    onSuccess: async ({ approved }) => {
      setApprovingDue(false);
      notify.success(
        approved
          ? `${approved} commission${approved === 1 ? '' : 's'} approved.`
          : 'No commissions are due for approval yet.',
      );
      await queryClient.invalidateQueries();
    },
    onError: (error) => notify.error(errorMessage(error)),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administration"
        title="Affiliates"
        description="Approve partners, monitor referrals and review commission activity."
        actions={
          <Button size="sm" onClick={() => setApprovingDue(true)}>
            <BadgeCheck className="h-4 w-4" /> Approve due commissions
          </Button>
        }
      />

      <Card>
        <CardHeader
          title="Affiliate accounts"
          description={affiliatesQuery.data ? `${affiliatesQuery.data.total} affiliate(s) found` : undefined}
          action={
            <SearchInput
              value={search}
              onChange={(value) => {
                setSearch(value);
                setPage(1);
              }}
              placeholder="Search name or code"
              className="w-full sm:w-64"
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

          {affiliatesQuery.isError ? (
            <ErrorState
              message={errorMessage(affiliatesQuery.error)}
              onRetry={() => void affiliatesQuery.refetch()}
            />
          ) : (
            <>
              <DataTable
                columns={columns}
                data={affiliatesQuery.data?.items ?? []}
                rowKey={(affiliate) => affiliate.id}
                isLoading={affiliatesQuery.isLoading}
                onRowClick={setSelected}
                caption="Affiliate accounts"
                emptyTitle="No affiliates found"
                emptyDescription="Try a different search term or status filter."
              />
              <Pagination
                page={affiliatesQuery.data?.page ?? page}
                pageSize={affiliatesQuery.data?.pageSize ?? PAGE_SIZE}
                total={affiliatesQuery.data?.total ?? 0}
                onPageChange={setPage}
              />
            </>
          )}
        </CardBody>
      </Card>

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? selected.user.name : 'Affiliate details'}
        description={selected ? `Code ${selected.code}` : undefined}
        size="xl"
        footer={
          <>
            <Button variant="ghost" onClick={() => setSelected(null)}>
              Close
            </Button>
            {selected && selected.status !== 'approved' && (
              <Button variant="primary" onClick={() => setConfirm({ affiliate: selected, status: 'approved' })}>
                Approve
              </Button>
            )}
            {selected && selected.status !== 'suspended' && (
              <Button variant="danger" onClick={() => setConfirm({ affiliate: selected, status: 'suspended' })}>
                Suspend
              </Button>
            )}
            {selected && (
              <Button variant="danger" onClick={() => setRemoving(selected)}>
                <Trash2 className="h-4 w-4" /> Delete
              </Button>
            )}
          </>
        }
      >
        {selected && (
          <div className="space-y-6">
            <dl className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              <DetailRow label="Email">{selected.user.email}</DetailRow>
              <DetailRow label="Code">
                <div className="flex flex-wrap items-center gap-2">
                  <code className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold dark:bg-slate-800">
                    {selected.code}
                  </code>
                  <CopyButton value={selected.code} label="Copy code" />
                </div>
              </DetailRow>
              <DetailRow label="Status">
                <StatusBadge status={selected.status} />
              </DetailRow>
              <DetailRow label="Joined">{formatDate(selected.joinedAt, true)}</DetailRow>
              <DetailRow label="Clicks">{selected.clicks.toLocaleString()}</DetailRow>
              <DetailRow label="Referrals">{selected.referralsCount}</DetailRow>
              <DetailRow label="Rank">
                {selected.rank ? <Badge variant="brand">{selected.rank.name}</Badge> : 'Unranked'}
              </DetailRow>
              <DetailRow label="Personal sales">{formatCurrency(selected.totalSales, 'PKR')}</DetailRow>
              <DetailRow label="Next rank">
                {selected.nextRank
                  ? `${selected.nextRank.name} at ${formatCurrency(selected.nextRank.minSales, 'PKR')}`
                  : 'Top rank reached'}
              </DetailRow>
              <DetailRow label="Pending earnings">{formatCurrency(selected.earnings.pending)}</DetailRow>
              <DetailRow label="Approved earnings">{formatCurrency(selected.earnings.approved)}</DetailRow>
              <DetailRow label="Paid earnings">{formatCurrency(selected.earnings.paid)}</DetailRow>
            </dl>

            <InfoNote>
              Commissions are <strong>single-level only</strong>: affiliates earn from their own referrals, not from
              downlines or secondary referrals.
            </InfoNote>

            <SectionReveal index={0} aria-labelledby="affiliate-referrals-heading" className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 id="affiliate-referrals-heading" className="text-sm font-semibold text-slate-900 dark:text-white">
                  Recent referrals
                </h3>
                <span className="text-xs text-slate-500 dark:text-slate-400">Latest {REFERRAL_PAGE_SIZE}</span>
              </div>
              {referralsQuery.isError ? (
                <ErrorState
                  message={errorMessage(referralsQuery.error)}
                  onRetry={() => {
                    void referralsQuery.refetch();
                  }}
                />
              ) : (
                <DataTable
                  columns={referralColumns}
                  data={referralsQuery.data?.items ?? []}
                  rowKey={(referral) => referral.id}
                  isLoading={referralsQuery.isLoading}
                  dense
                  caption={`Referrals for ${selected.code}`}
                  emptyTitle="No referrals yet"
                  emptyDescription="Referrals will appear here after a customer uses this affiliate code."
                />
              )}
            </SectionReveal>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(removing)}
        title="Delete affiliate account"
        message={
          removing
            ? `Delete the affiliate account of ${removing.user.name} (code ${removing.code})? Their login and student account stay, and people they invited lose this sponsor. This cannot be undone. Accounts with commissions, payouts or orders on record cannot be deleted; suspend those instead.`
            : ''
        }
        confirmLabel="Delete account"
        tone="danger"
        loading={removeMutation.isPending}
        onConfirm={() => {
          if (removing) removeMutation.mutate(removing);
        }}
        onCancel={() => setRemoving(null)}
      />

      <ConfirmDialog
        open={approvingDue}
        title="Approve due commissions"
        message="Approve every pending commission whose refund period has ended? Affiliates can then withdraw them. This is recorded in the audit log."
        confirmLabel="Approve"
        tone="primary"
        loading={approveDue.isPending}
        onConfirm={() => approveDue.mutate()}
        onCancel={() => setApprovingDue(false)}
      />

      <ConfirmDialog
        open={Boolean(confirm)}
        title={confirm?.status === 'approved' ? 'Approve affiliate' : 'Suspend affiliate'}
        message={
          confirm
            ? confirm.status === 'approved'
              ? `Grant affiliate access to ${confirm.affiliate.user.name}?`
              : `Suspend ${confirm.affiliate.user.name}? Their referral code will stop earning commission.`
            : ''
        }
        confirmLabel={confirm?.status === 'approved' ? 'Approve' : 'Suspend'}
        tone={confirm?.status === 'approved' ? 'primary' : 'danger'}
        loading={statusMutation.isPending}
        onConfirm={confirmStatusChange}
        onCancel={() => setConfirm(null)}
      />
    </div>
  );
}
