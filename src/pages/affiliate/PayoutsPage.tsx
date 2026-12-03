import { useState, useMemo } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { ArrowLeft, Info, Wallet, X } from 'lucide-react';
import { z } from 'zod';
import { affiliateService } from '@/services/affiliateService';
import { catalogService } from '@/services/catalogService';
import { kycService } from '@/services/kycService';
import { errorMessage } from '@/services/errors';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { FormField, Input, Select, Textarea } from '@/components/ui/FormField';
import { InfoNote, PageHeader } from '@/components/ui/Misc';
import { Pagination } from '@/components/ui/Pagination';
import { StatusBadge } from '@/components/ui/Badge';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/States';
import type { Payout } from '@/types';
import { formatCurrency, formatDate } from '@/utils/format';
import { notify } from '@/utils/toast';

const PAGE_SIZE = 10;

type PayoutFormValues = {
  amount: string;
  method: string;
  accountDetails: string;
};

/** Payout requests and their history. All limits and methods come from public settings. */
export default function PayoutsPage() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [requesting, setRequesting] = useState(false);

  const settingsQuery = useQuery({
    queryKey: ['settings', 'public'],
    queryFn: catalogService.publicSettings,
  });
  const meQuery = useQuery({
    queryKey: ['affiliate', 'me'],
    queryFn: affiliateService.me,
  });
  const kycQuery = useQuery({ queryKey: ['kyc'], queryFn: kycService.mine });
  const historyQuery = useQuery({
    queryKey: ['affiliate', 'payouts', { page, pageSize: PAGE_SIZE }],
    queryFn: () => affiliateService.payouts({ page, pageSize: PAGE_SIZE }),
  });

  const settings = settingsQuery.data;
  const profile = meQuery.data;
  const currency = settings?.currency ?? 'USD';
  const minimumPayout = settings?.minimumPayout ?? 0;
  const approvedEarnings = profile?.earnings.approved ?? 0;
  const methods = useMemo(() => settings?.paymentMethods.filter((method) => method.enabled) ?? [], [settings]);

  // Amount stays a string in the form so empty inputs get a readable validation message.
  const schema = useMemo(
    () =>
      z
        .object({
          amount: z.string().min(1, 'Enter the amount you want to withdraw.'),
          method: z.string().min(1, 'Choose a payment method.'),
          accountDetails: z.string().trim().min(5, 'Enter account details of at least 5 characters.'),
        })
        .superRefine((values, ctx) => {
          const amount = Number(values.amount);
          if (!Number.isFinite(amount) || amount <= 0) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['amount'],
              message: 'Enter a valid amount greater than zero.',
            });
            return;
          }
          if (amount < minimumPayout) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['amount'],
              message: `Minimum payout is ${formatCurrency(minimumPayout, currency)}.`,
            });
          }
          if (amount > approvedEarnings) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['amount'],
              message: `Amount exceeds your approved earnings (${formatCurrency(approvedEarnings, currency)}).`,
            });
          }
        }),
    [minimumPayout, approvedEarnings, currency],
  );

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<PayoutFormValues>({
    resolver: zodResolver(schema),
    mode: 'onBlur',
    defaultValues: { amount: '', method: '', accountDetails: '' },
  });

  const mutation = useMutation({
    mutationFn: affiliateService.requestPayout,
    onSuccess: async () => {
      notify.success('Payout request submitted. An administrator will review it shortly.');
      reset({ amount: '', method: '', accountDetails: '' });
      setRequesting(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['affiliate', 'payouts'] }),
        queryClient.invalidateQueries({ queryKey: ['affiliate', 'me'] }),
        queryClient.invalidateQueries({ queryKey: ['affiliate', 'dashboard'] }),
      ]);
    },
    onError: (requestError) => notify.error(errorMessage(requestError)),
  });

  const verified = kycQuery.data?.status === 'approved';
  const canRequest = verified && profile?.status === 'approved' && approvedEarnings >= minimumPayout && methods.length > 0;

  const onSubmit = (values: PayoutFormValues) => {
    mutation.mutate({
      amount: Number(values.amount),
      method: values.method,
      accountDetails: values.accountDetails.trim(),
    });
  };

  const columns: Column<Payout>[] = [
    {
      key: 'requested',
      header: 'Requested',
      cell: (row) => <span className="whitespace-nowrap">{formatDate(row.requestedAt)}</span>,
    },
    {
      key: 'amount',
      header: 'Amount',
      cell: (row) => (
        <span className="font-semibold text-slate-900 dark:text-white">{formatCurrency(row.amount, row.currency)}</span>
      ),
    },
    { key: 'method', header: 'Method', cell: (row) => row.method },
    { key: 'status', header: 'Status', cell: (row) => <StatusBadge status={row.status} /> },
    {
      key: 'account',
      header: 'Account',
      cell: (row) => <span className="break-all text-xs">{row.accountDetails}</span>,
      hiddenOnMobile: true,
    },
    {
      key: 'notes',
      header: 'Notes',
      cell: (row) => (
        <span className="text-xs text-slate-500 dark:text-slate-400">{row.notes || '—'}</span>
      ),
    },
  ];

  const renderRequestForm = () => {
    if (settingsQuery.isLoading || meQuery.isLoading) {
      return (
        <div className="space-y-4 p-5" aria-busy="true" aria-live="polite">
          <Skeleton className="h-16 w-full rounded-xl" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-24 w-full" />
          <span className="sr-only">Loading payout settings…</span>
        </div>
      );
    }

    if (settingsQuery.isError || meQuery.isError) {
      return (
        <div className="p-5">
          <ErrorState
            message={errorMessage(settingsQuery.error ?? meQuery.error)}
            onRetry={() => {
              void settingsQuery.refetch();
              void meQuery.refetch();
            }}
          />
        </div>
      );
    }

    if (!settings || !profile) {
      return (
        <div className="p-5">
          <EmptyState
            title="No affiliate profile found"
            description="Join the affiliate program from your profile page before requesting a payout."
            action={
              <Link to="/dashboard/profile">
                <Button size="sm">Go to profile</Button>
              </Link>
            }
          />
        </div>
      );
    }

    return (
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5 p-5" noValidate>
        <InfoNote tone="info">
          <div className="flex items-start gap-2">
            <Wallet className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">Minimum payout: {formatCurrency(minimumPayout, currency)}</p>
              <p className="mt-0.5">
                Approved earnings available: {formatCurrency(approvedEarnings, currency)}. Only approved commissions can
                be withdrawn.
              </p>
            </div>
          </div>
        </InfoNote>

        {kycQuery.data && !verified && (
          <InfoNote tone="warning">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p>
                {kycQuery.data.status === 'pending'
                  ? 'Your KYC is under review. Withdrawals unlock once it is approved.'
                  : 'KYC approval is required before you can withdraw.'}
              </p>
              <Link to="/affiliate/profile?tab=kyc">
                <Button type="button" size="sm" variant="outline">
                  {kycQuery.data.status === 'pending' ? 'View status' : 'Complete KYC'}
                </Button>
              </Link>
            </div>
          </InfoNote>
        )}

        {profile.status !== 'approved' && (
          <InfoNote tone="warning">
            Your affiliate account is {profile.status}. Payout requests unlock once an administrator approves it.
          </InfoNote>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label="Amount"
            htmlFor="payout-amount"
            required
            error={errors.amount?.message}
            hint={`Up to ${formatCurrency(approvedEarnings, currency)} available.`}
          >
            <Input
              id="payout-amount"
              type="number"
              step="0.01"
              min={minimumPayout}
              placeholder="0.00"
              aria-invalid={Boolean(errors.amount)}
              {...register('amount')}
            />
          </FormField>
          <FormField label="Payment method" htmlFor="payout-method" required error={errors.method?.message}>
            <Select id="payout-method" aria-invalid={Boolean(errors.method)} {...register('method')}>
              <option value="">Select a method</option>
              {methods.map((method) => (
                <option key={method.id} value={method.name}>
                  {method.name}
                </option>
              ))}
            </Select>
          </FormField>
        </div>

        <FormField
          label="Account details"
          htmlFor="payout-account"
          required
          error={errors.accountDetails?.message}
          hint="Enter the account name and number, or the email address, matching your chosen method."
        >
          <Textarea
            id="payout-account"
            rows={3}
            placeholder="e.g. Account holder and last 4 digits"
            aria-invalid={Boolean(errors.accountDetails)}
            {...register('accountDetails')}
          />
        </FormField>

        {mutation.isError && (
          <p role="alert" className="text-sm font-medium text-rose-600 dark:text-rose-400">
            {errorMessage(mutation.error)}
          </p>
        )}

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Requests are reviewed by an administrator before payment.
          </p>
          <Button type="submit" loading={mutation.isPending} disabled={!canRequest}>
            Request payout
          </Button>
        </div>
      </form>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Affiliate program"
        title="Withdrawals"
        description="Request payment of your approved commissions and review previous payout requests."
        actions={
          <>
            <Link to="/affiliate">
              <Button variant="outline" size="sm">
                <ArrowLeft className="h-4 w-4" /> Dashboard
              </Button>
            </Link>
            <Button
              size="sm"
              onClick={() => setRequesting((open) => !open)}
              aria-expanded={requesting}
              aria-controls="payout-request"
            >
              <Wallet className="h-4 w-4" /> Withdraw request
            </Button>
          </>
        }
      />

      <div id="payout-request" className={requesting ? undefined : 'hidden'}>
        {requesting && (
          <Card>
            <CardHeader
              title="Request a payout"
              description="Choose how you want to receive your approved earnings."
              action={
                <Button variant="ghost" size="sm" onClick={() => setRequesting(false)}>
                  <X className="h-4 w-4" /> Close
                </Button>
              }
            />
            {renderRequestForm()}
          </Card>
        )}
      </div>

      <Card>
        <CardHeader title="Payout history" description="All of your payout requests and their current status." />
        <CardBody className="space-y-4">
          {historyQuery.isError ? (
            <ErrorState
              message={errorMessage(historyQuery.error)}
              onRetry={() => {
                void historyQuery.refetch();
              }}
            />
          ) : (
            <>
              <DataTable
                columns={columns}
                data={historyQuery.data?.items ?? []}
                rowKey={(row) => row.id}
                isLoading={historyQuery.isLoading}
                caption="Payout request history"
                emptyTitle="No payouts yet"
                emptyDescription="Once you request a payout, its status and notes will appear here."
              />
              {!historyQuery.isLoading && (
                <Pagination
                  page={historyQuery.data?.page ?? page}
                  pageSize={historyQuery.data?.pageSize ?? PAGE_SIZE}
                  total={historyQuery.data?.total ?? 0}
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
