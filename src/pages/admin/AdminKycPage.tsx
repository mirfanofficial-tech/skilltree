import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye } from 'lucide-react';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { FormField, Textarea } from '@/components/ui/FormField';
import { Modal } from '@/components/ui/Modal';
import { Pagination } from '@/components/ui/Pagination';
import { PageHeader } from '@/components/ui/Misc';
import { ErrorState, PageLoading } from '@/components/ui/States';
import { Tabs, type TabItem } from '@/components/ui/Tabs';
import { errorMessage } from '@/services/errors';
import { kycService } from '@/services/kycService';
import type { KycSummary } from '@/types';
import { formatDate } from '@/utils/format';
import { notify } from '@/utils/toast';

type Filter = 'pending' | 'approved' | 'rejected' | 'all';
const PAGE_SIZE = 10;

const TABS: TabItem<Filter>[] = [
  { id: 'pending', label: 'Pending' },
  { id: 'approved', label: 'Approved' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'all', label: 'All' },
];

export default function AdminKycPage() {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<Filter>('pending');
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);
  const [note, setNote] = useState('');

  const list = useQuery({
    queryKey: ['admin', 'kyc', filter, page],
    queryFn: () => kycService.adminList({ page, pageSize: PAGE_SIZE, status: filter === 'all' ? undefined : filter }),
  });
  // Documents are fetched only on demand and dropped from memory when the dialog closes.
  const detail = useQuery({
    queryKey: ['admin', 'kyc-detail', openId],
    queryFn: () => kycService.adminDetail(openId!),
    enabled: Boolean(openId),
    gcTime: 0,
    staleTime: Infinity,
  });

  const close = () => {
    setOpenId(null);
    setNote('');
  };

  const review = useMutation({
    mutationFn: (status: 'approved' | 'rejected') => kycService.review(openId!, { status, note: note.trim() }),
    onSuccess: async () => {
      notify.success('KYC request updated.');
      close();
      await queryClient.invalidateQueries({ queryKey: ['admin', 'kyc'] });
    },
    onError: (problem) => notify.error(errorMessage(problem)),
  });

  const reject = () => {
    if (!note.trim()) notify.error('Give a reason so the member knows what to fix.');
    else review.mutate('rejected');
  };

  const columns: Column<KycSummary>[] = [
    { key: 'name', header: 'Member', cell: (row) => <span className="font-medium">{row.name}</span> },
    { key: 'email', header: 'Email', cell: (row) => row.email, hiddenOnMobile: true },
    { key: 'submitted', header: 'Submitted', cell: (row) => (row.submittedAt ? formatDate(row.submittedAt) : '—') },
    { key: 'status', header: 'Status', cell: (row) => <StatusBadge status={row.status} /> },
    {
      key: 'action',
      header: 'Action',
      cell: (row) => (
        <Button variant="outline" size="sm" onClick={() => setOpenId(row.id)}>
          <Eye className="h-3.5 w-3.5" /> Review
        </Button>
      ),
    },
  ];

  const data = detail.data;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administration"
        title="KYC requests"
        description="Check identity documents. Members can withdraw only after approval."
      />
      <Card>
        <CardBody className="space-y-4">
          <Tabs
            tabs={TABS}
            value={filter}
            onChange={(value) => {
              setFilter(value);
              setPage(1);
            }}
          />
          {list.isError ? (
            <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />
          ) : (
            <>
              <DataTable
                columns={columns}
                data={list.data?.items ?? []}
                rowKey={(row) => row.id}
                isLoading={list.isLoading}
                caption="KYC requests"
                emptyTitle="No requests here"
                emptyDescription="Submitted documents will appear in this list."
              />
              {!list.isLoading && (
                <Pagination page={page} pageSize={PAGE_SIZE} total={list.data?.total ?? 0} onPageChange={setPage} />
              )}
            </>
          )}
        </CardBody>
      </Card>

      <Modal
        open={Boolean(openId)}
        onClose={close}
        size="xl"
        title="Review KYC"
        footer={
          data && data.status !== 'rejected' ? (
            <>
              <Button variant="outline" onClick={reject} disabled={review.isPending}>
                {data.status === 'approved' ? 'Revoke approval' : 'Reject'}
              </Button>
              {data.status === 'pending' && (
                <Button onClick={() => review.mutate('approved')} loading={review.isPending}>
                  Approve
                </Button>
              )}
            </>
          ) : undefined
        }
      >
        {detail.isError ? (
          <ErrorState message={errorMessage(detail.error)} onRetry={() => void detail.refetch()} />
        ) : !data ? (
          <PageLoading label="Opening documents…" />
        ) : (
          <div className="space-y-5">
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              {(
                [
                  ['Name on CNIC', data.fullName],
                  ['CNIC number', data.idNumber],
                  ['Date of birth', formatDate(data.dateOfBirth)],
                  ['Mobile', data.phone],
                  ['Address', `${data.address}, ${data.city}`],
                  ['Account', `${data.name} (${data.email})`],
                ] as const
              ).map(([label, value]) => (
                <div key={label}>
                  <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
                  <dd className="break-words font-medium text-slate-900 dark:text-white">{value}</dd>
                </div>
              ))}
            </dl>
            <div className="grid gap-3 sm:grid-cols-3">
              {(
                [
                  ['CNIC front', data.idFront],
                  ['CNIC back', data.idBack],
                  ['Selfie', data.selfie],
                ] as const
              ).map(([label, src]) => (
                <figure key={label}>
                  <img src={src} alt={label} className="h-40 w-full rounded-lg bg-slate-100 object-contain dark:bg-slate-800" />
                  <figcaption className="mt-1 text-center text-xs text-slate-500">{label}</figcaption>
                </figure>
              ))}
            </div>
            {data.status === 'rejected' ? (
              <p className="text-sm text-rose-600">Rejected: {data.note}</p>
            ) : (
              <FormField label="Note to the member" htmlFor="kyc-note" hint="Required when rejecting.">
                <Textarea id="kyc-note" rows={2} maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} />
              </FormField>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
