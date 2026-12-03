/**
 * Admin payout review queue with notes-driven approve/reject/paid decisions.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { FormField, Textarea } from '@/components/ui/FormField';
import { CopyButton, InfoNote, PageHeader, SearchInput } from '@/components/ui/Misc';
import { Modal } from '@/components/ui/Modal';
import { Pagination } from '@/components/ui/Pagination';
import { ErrorState } from '@/components/ui/States';
import { Tabs, type TabItem } from '@/components/ui/Tabs';
import { useDebounce } from '@/hooks/useDebounce';
import { adminService } from '@/services/adminService';
import { errorMessage } from '@/services/errors';
import type { Payout, PayoutStatus } from '@/types';
import { formatCurrency, formatDate } from '@/utils/format';
import { notify } from '@/utils/toast';

type StatusFilter = PayoutStatus | 'all';

interface PendingChange {
  payout: Payout;
  status: PayoutStatus;
  notes: string;
}

const notesSchema = z.object({
  notes: z.string().max(1000, 'Notes must be 1000 characters or less.'),
});
type NotesForm = z.infer<typeof notesSchema>;

const PAGE_SIZE = 10;

const statusTabs: TabItem<StatusFilter>[] = [
  { id: 'all', label: 'All' },
  { id: 'pending', label: 'Pending' },
  { id: 'approved', label: 'Approved' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'paid', label: 'Paid' },
];

const payoutLabels: Record<PayoutStatus, string> = {
  pending: 'Payout returned to pending',
  approved: 'Payout approved',
  rejected: 'Payout rejected',
  paid: 'Payout marked as paid',
};

function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="mt-1 break-words text-sm text-slate-800 dark:text-slate-100">{children}</dd>
    </div>
  );
}

export default function AdminPayoutsPage() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [selected, setSelected] = useState<Payout | null>(null);
  const [pending, setPending] = useState<PendingChange | null>(null);
  const debouncedSearch = useDebounce(search);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<NotesForm>({
    resolver: zodResolver(notesSchema),
    defaultValues: { notes: '' },
  });

  // Keep the review notes in sync with the payout currently being inspected.
  useEffect(() => {
    reset({ notes: selected?.notes ?? '' });
  }, [selected, reset]);

  const payoutsQuery = useQuery({
    queryKey: ['admin', 'payouts', { page, pageSize: PAGE_SIZE, search: debouncedSearch, status }],
    queryFn: () =>
      adminService.payouts({
        page,
        pageSize: PAGE_SIZE,
        search: debouncedSearch || undefined,
        status: status === 'all' ? undefined : status,
      }),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, nextStatus, notes }: { id: string; nextStatus: PayoutStatus; notes?: string }) =>
      adminService.updatePayout(id, { status: nextStatus, notes }),
    onSuccess: (updated, variables) => {
      notify.success(payoutLabels[variables.nextStatus]);
      void queryClient.invalidateQueries({ queryKey: ['admin'] });
      setSelected(updated);
      setPending(null);
    },
    onError: (error) => notify.error(errorMessage(error)),
  });

  // Destructive decisions ask for confirmation; approval goes through immediately.
  const requestStatus = (nextStatus: PayoutStatus) => {
    if (!selected) return;
    void handleSubmit((values) => {
      const notes = values.notes.trim();
      if (nextStatus === 'rejected' || nextStatus === 'paid') {
        setPending({ payout: selected, status: nextStatus, notes });
        return;
      }
      updateMutation.mutate({ id: selected.id, nextStatus, notes });
    })();
  };

  const confirmChange = () => {
    if (!pending) return;
    updateMutation.mutate({
      id: pending.payout.id,
      nextStatus: pending.status,
      notes: pending.notes,
    });
  };

  const columns: Column<Payout>[] = [
    {
      key: 'id',
      header: 'Payout',
      cell: (payout) => (
        <button
          type="button"
          onClick={() => setSelected(payout)}
          className="rounded-lg text-left font-medium text-brand-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:text-brand-300"
          aria-label={`Review payout ${payout.id}`}
        >
          {payout.id}
        </button>
      ),
    },
    {
      key: 'affiliate',
      header: 'Affiliate',
      cell: (payout) => (
        <span>
          <span className="block font-medium text-slate-800 dark:text-slate-100">{payout.affiliateName}</span>
          <span className="block text-xs text-slate-400 dark:text-slate-500">{payout.affiliateId}</span>
        </span>
      ),
    },
    {
      key: 'amount',
      header: 'Amount',
      cell: (payout) => (
        <span className="whitespace-nowrap font-medium">{formatCurrency(payout.amount, payout.currency)}</span>
      ),
    },
    {
      key: 'method',
      header: 'Method',
      cell: (payout) => payout.method,
      hiddenOnMobile: true,
    },
    {
      key: 'requested',
      header: 'Requested',
      cell: (payout) => <span className="whitespace-nowrap">{formatDate(payout.requestedAt)}</span>,
      hiddenOnMobile: true,
    },
    {
      key: 'status',
      header: 'Status',
      cell: (payout) => <StatusBadge status={payout.status} />,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administration"
        title="Payouts"
        description="Review affiliate withdrawal requests and update their payment status."
      />

      <Card>
        <CardHeader
          title="Payout requests"
          description={payoutsQuery.data ? `${payoutsQuery.data.total} payout(s) found` : undefined}
          action={
            <SearchInput
              value={search}
              onChange={(value) => {
                setSearch(value);
                setPage(1);
              }}
              placeholder="Search affiliate or ID"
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

          {payoutsQuery.isError ? (
            <ErrorState message={errorMessage(payoutsQuery.error)} onRetry={() => void payoutsQuery.refetch()} />
          ) : (
            <>
              <DataTable
                columns={columns}
                data={payoutsQuery.data?.items ?? []}
                rowKey={(payout) => payout.id}
                isLoading={payoutsQuery.isLoading}
                onRowClick={setSelected}
                caption="Affiliate payouts"
                emptyTitle="No payouts found"
                emptyDescription="Try a different search term or status filter."
              />
              <Pagination
                page={payoutsQuery.data?.page ?? page}
                pageSize={payoutsQuery.data?.pageSize ?? PAGE_SIZE}
                total={payoutsQuery.data?.total ?? 0}
                onPageChange={setPage}
              />
            </>
          )}
        </CardBody>
      </Card>

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title="Review payout"
        description={selected ? `${selected.id} · ${selected.affiliateName}` : undefined}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setSelected(null)}>
              Close
            </Button>
            {selected?.status === 'pending' && <Button onClick={() => requestStatus('approved')}>Approve</Button>}
            {selected && ['pending', 'approved'].includes(selected.status) && (
              <Button variant="outline" onClick={() => requestStatus('rejected')}>
                Reject
              </Button>
            )}
            {selected?.status === 'approved' && (
              <Button onClick={() => requestStatus('paid')}>Mark as paid</Button>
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
              <DetailRow label="Amount">{formatCurrency(selected.amount, selected.currency)}</DetailRow>
              <DetailRow label="Affiliate">{selected.affiliateName}</DetailRow>
              <DetailRow label="Method">{selected.method}</DetailRow>
              <DetailRow label="Requested">{formatDate(selected.requestedAt, true)}</DetailRow>
              <DetailRow label="Processed">{formatDate(selected.processedAt, true)}</DetailRow>
              <DetailRow label="Payout ID">
                <div className="flex flex-wrap items-center gap-2">
                  <code className="rounded bg-slate-100 px-2 py-0.5 text-xs dark:bg-slate-800">{selected.id}</code>
                  <CopyButton value={selected.id} label="Copy ID" />
                </div>
              </DetailRow>
            </dl>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/50">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Account details
              </p>
              <p className="mt-1 break-words text-sm text-slate-800 dark:text-slate-100">
                {selected.accountDetails || 'No account details provided.'}
              </p>
            </div>

            <FormField
              label="Review notes"
              htmlFor="payout-notes"
              error={errors.notes?.message}
              hint="These notes are saved with the payout and appear in the audit trail."
            >
              <Textarea id="payout-notes" rows={4} {...register('notes')} placeholder="Add context for this decision…" />
            </FormField>

            {['paid', 'rejected'].includes(selected.status) && (
              <InfoNote tone="info">This payout is final; no further review actions are available.</InfoNote>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(pending)}
        title={pending?.status === 'paid' ? 'Mark payout as paid?' : 'Reject this payout?'}
        message={
          pending
            ? pending.status === 'paid'
              ? `Confirm that ${pending.payout.amount} ${pending.payout.currency} was sent to ${pending.payout.affiliateName}? This moves funds from approved to paid.`
              : `Reject the payout for ${pending.payout.affiliateName}? The request will be closed.`
            : ''
        }
        confirmLabel={pending?.status === 'paid' ? 'Mark as paid' : 'Reject payout'}
        tone="danger"
        loading={updateMutation.isPending}
        onConfirm={confirmChange}
        onCancel={() => setPending(null)}
      />
    </div>
  );
}
