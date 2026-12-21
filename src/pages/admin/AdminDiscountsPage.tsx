/** Discount codes that students can enter on the register page when they pick a package. */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Pencil, Plus, Tag, Trash2 } from 'lucide-react';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { Checkbox, FormField, Input, Select } from '@/components/ui/FormField';
import { InfoNote, PageHeader } from '@/components/ui/Misc';
import { Modal } from '@/components/ui/Modal';
import { ErrorState } from '@/components/ui/States';
import { adminService } from '@/services/adminService';
import { catalogService } from '@/services/catalogService';
import { errorMessage } from '@/services/errors';
import type { DiscountCode, DiscountInput } from '@/types';
import { formatCurrency } from '@/utils/format';
import { notify } from '@/utils/toast';

const schema = z
  .object({
    code: z
      .string()
      .trim()
      .min(2, 'Enter a code.')
      .regex(/^[A-Za-z0-9_-]+$/, 'Use letters, numbers, - or _ only.'),
    kind: z.enum(['percent', 'fixed']),
    value: z.number({ invalid_type_error: 'Enter the discount.' }).positive('Must be more than 0.'),
    packageId: z.string(),
    expiresAt: z.string(),
    maxUses: z.string().regex(/^\d*$/, 'Use a whole number.'),
    isActive: z.boolean(),
  })
  .refine((values) => values.kind !== 'percent' || values.value < 100, {
    message: 'A percent discount must be below 100.',
    path: ['value'],
  });
type FormValues = z.infer<typeof schema>;

const defaults: FormValues = { code: '', kind: 'percent', value: 10, packageId: '', expiresAt: '', maxUses: '', isActive: true };

export default function AdminDiscountsPage() {
  const queryClient = useQueryClient();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<DiscountCode | null>(null);
  const [deleting, setDeleting] = useState<DiscountCode | null>(null);

  const codesQuery = useQuery({ queryKey: ['admin', 'discounts'], queryFn: adminService.discounts });
  const packagesQuery = useQuery({ queryKey: ['packages', 'discount-form'], queryFn: () => catalogService.packages() });
  const packages = packagesQuery.data?.items ?? [];

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: defaults });
  const kind = watch('kind');

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: ['admin', 'discounts'] });
  const close = () => {
    setFormOpen(false);
    setEditing(null);
  };

  const saveMutation = useMutation({
    mutationFn: (values: DiscountInput) =>
      editing ? adminService.updateDiscount(editing.id, values) : adminService.createDiscount(values),
    onSuccess: (saved) => {
      notify.success(editing ? `${saved.code} updated.` : `${saved.code} created.`);
      invalidate();
      close();
    },
    onError: (error) => notify.error(errorMessage(error)),
  });

  const deleteMutation = useMutation({
    mutationFn: (row: DiscountCode) => adminService.deleteDiscount(row.id),
    onSuccess: () => {
      notify.success('Discount code deleted.');
      invalidate();
      setDeleting(null);
    },
    onError: (error) => notify.error(errorMessage(error)),
  });

  const openCreate = () => {
    setEditing(null);
    reset(defaults);
    setFormOpen(true);
  };

  const openEdit = (row: DiscountCode) => {
    setEditing(row);
    reset({
      code: row.code,
      kind: row.kind,
      value: row.value,
      packageId: row.packageId ?? '',
      expiresAt: row.expiresAt ? row.expiresAt.slice(0, 10) : '',
      maxUses: row.maxUses === null ? '' : String(row.maxUses),
      isActive: row.isActive,
    });
    setFormOpen(true);
  };

  const onSubmit = (values: FormValues) =>
    saveMutation.mutate({
      code: values.code.trim().toUpperCase(),
      kind: values.kind,
      value: values.value,
      packageId: values.packageId || null,
      // The code works through the end of the chosen day.
      expiresAt: values.expiresAt ? new Date(`${values.expiresAt}T23:59:59`).toISOString() : null,
      maxUses: values.maxUses ? Number(values.maxUses) : null,
      isActive: values.isActive,
    });

  const columns: Column<DiscountCode>[] = [
    {
      key: 'code',
      header: 'Code',
      cell: (row) => (
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-600 dark:bg-brand-950 dark:text-brand-300">
            <Tag className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block truncate font-mono font-semibold text-slate-900 dark:text-white">{row.code}</span>
            <span className="block truncate text-xs text-slate-400">{row.packageName ?? 'Any package'}</span>
          </span>
        </div>
      ),
    },
    {
      key: 'value',
      header: 'Discount',
      cell: (row) => (
        <span className="whitespace-nowrap font-semibold">
          {row.kind === 'percent' ? `${row.value}% off` : `${formatCurrency(row.value, 'PKR')} off`}
        </span>
      ),
    },
    {
      key: 'used',
      header: 'Used',
      cell: (row) => (row.maxUses === null ? `${row.usedCount}` : `${row.usedCount} / ${row.maxUses}`),
      hiddenOnMobile: true,
    },
    {
      key: 'expires',
      header: 'Expires',
      cell: (row) => (row.expiresAt ? new Date(row.expiresAt).toLocaleDateString() : 'Never'),
      hiddenOnMobile: true,
    },
    { key: 'status', header: 'Status', cell: (row) => <StatusBadge status={row.isActive ? 'active' : 'suspended'} /> },
    {
      key: 'actions',
      header: 'Actions',
      cell: (row) => (
        <div className="flex flex-wrap items-center gap-1">
          <Button variant="outline" size="sm" onClick={() => openEdit(row)}>
            <Pencil className="h-3.5 w-3.5" /> Edit
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
            onClick={() => setDeleting(row)}
          >
            <Trash2 className="h-3.5 w-3.5" /> Delete
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administration"
        title="Discount codes"
        description="Codes students enter on the register page to get money off a package."
        actions={
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4" /> New code
          </Button>
        }
      />

      <InfoNote tone="info">
        The student pays the discounted price, and the sponsor's commission is worked out on what was actually paid. Turn a
        code off to stop it being used without losing its history.
      </InfoNote>

      <Card>
        <CardHeader
          title="All codes"
          description={codesQuery.data ? `${codesQuery.data.length} code(s)` : undefined}
        />
        <CardBody>
          {codesQuery.isError ? (
            <ErrorState message={errorMessage(codesQuery.error)} onRetry={() => void codesQuery.refetch()} />
          ) : (
            <DataTable
              columns={columns}
              data={codesQuery.data ?? []}
              rowKey={(row) => row.id}
              isLoading={codesQuery.isLoading}
              caption="Discount codes"
              emptyTitle="No discount codes yet"
              emptyDescription="Create a code such as WELCOME10 to offer a discount."
            />
          )}
        </CardBody>
      </Card>

      <Modal
        open={formOpen}
        onClose={close}
        title={editing ? 'Edit discount code' : 'New discount code'}
        description="Choose how much it takes off and when it can be used."
        footer={
          <>
            <Button variant="ghost" onClick={close}>
              Cancel
            </Button>
            <Button onClick={() => void handleSubmit(onSubmit)()} loading={saveMutation.isPending}>
              {editing ? 'Save changes' : 'Create code'}
            </Button>
          </>
        }
      >
        <form className="space-y-4" onSubmit={handleSubmit(onSubmit)}>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Code" htmlFor="disc-code" required error={errors.code?.message} hint="Shown in capitals; letters and numbers.">
              <Input id="disc-code" autoCapitalize="characters" placeholder="WELCOME10" {...register('code')} />
            </FormField>
            <FormField label="Type" htmlFor="disc-kind" required>
              <Select id="disc-kind" {...register('kind')}>
                <option value="percent">Percent off</option>
                <option value="fixed">Amount off</option>
              </Select>
            </FormField>
            <FormField
              label={kind === 'percent' ? 'Percent (%)' : 'Amount (PKR)'}
              htmlFor="disc-value"
              required
              error={errors.value?.message}
            >
              <Input id="disc-value" type="number" min="0" step="0.01" {...register('value', { valueAsNumber: true })} />
            </FormField>
            <FormField label="Package" htmlFor="disc-package" hint="Leave on 'Any package' for all.">
              <Select id="disc-package" {...register('packageId')}>
                <option value="">Any package</option>
                {packages.map((pkg) => (
                  <option key={pkg.id} value={pkg.id}>
                    {pkg.name}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Last day" htmlFor="disc-expires" hint="Optional.">
              <Input id="disc-expires" type="date" {...register('expiresAt')} />
            </FormField>
            <FormField label="Usage limit" htmlFor="disc-max" error={errors.maxUses?.message} hint="Optional. Total uses allowed.">
              <Input id="disc-max" inputMode="numeric" placeholder="e.g. 50" {...register('maxUses')} />
            </FormField>
          </div>
          <Checkbox label="Active (students can use this code)" {...register('isActive')} />
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete discount code"
        message={deleting ? `Delete ${deleting.code}? Orders that already used it keep their discount.` : ''}
        confirmLabel="Delete code"
        tone="danger"
        loading={deleteMutation.isPending}
        onConfirm={() => {
          if (deleting) deleteMutation.mutate(deleting);
        }}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
