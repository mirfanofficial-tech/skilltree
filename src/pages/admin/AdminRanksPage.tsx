/**
 * Admin-managed rank ladder. An affiliate's rank is the highest active tier
 * whose minimum personal sales volume has been reached.
 */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Award, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { Checkbox, FormField, Input } from '@/components/ui/FormField';
import { InfoNote, PageHeader } from '@/components/ui/Misc';
import { Modal } from '@/components/ui/Modal';
import { ErrorState } from '@/components/ui/States';
import { adminService } from '@/services/adminService';
import { errorMessage } from '@/services/errors';
import type { RankInput, RankTier } from '@/types';
import { formatCurrency } from '@/utils/format';
import { notify } from '@/utils/toast';

const schema = z.object({
  name: z.string().trim().min(2, 'Enter a rank name.'),
  slug: z
    .string()
    .trim()
    .min(1, 'Slug is required.')
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and hyphens.'),
  minSales: z
    .number({ invalid_type_error: 'Enter the minimum sales.' })
    .min(0, 'Minimum sales cannot be negative.'),
  sortOrder: z
    .number({ invalid_type_error: 'Enter a valid number.' })
    .int('Use a whole number.')
    .min(0, 'Must be zero or greater.'),
  isActive: z.boolean(),
});
type FormValues = z.infer<typeof schema>;

const defaults: FormValues = {
  name: '',
  slug: '',
  minSales: 0,
  sortOrder: 0,
  isActive: true,
};

function slugify(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export default function AdminRanksPage() {
  const queryClient = useQueryClient();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<RankTier | null>(null);
  const [deleting, setDeleting] = useState<RankTier | null>(null);

  const ranksQuery = useQuery({
    queryKey: ['admin', 'ranks'],
    queryFn: adminService.ranks,
  });

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: defaults });

  const nameValue = watch('name');
  const slugValue = watch('slug');

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin', 'ranks'] });
    void queryClient.invalidateQueries({ queryKey: ['admin', 'affiliates'] });
    void queryClient.invalidateQueries({ queryKey: ['affiliate'] });
  };

  const saveMutation = useMutation({
    mutationFn: (values: RankInput) =>
      editing ? adminService.updateRank(editing.id, values) : adminService.createRank(values),
    onSuccess: (saved) => {
      notify.success(editing ? `${saved.name} updated.` : `${saved.name} created.`);
      invalidate();
      setFormOpen(false);
      setEditing(null);
    },
    onError: (error) => notify.error(errorMessage(error)),
  });

  const deleteMutation = useMutation({
    mutationFn: (rank: RankTier) => adminService.deleteRank(rank.id),
    onSuccess: () => {
      notify.success('Rank deleted.');
      invalidate();
      setDeleting(null);
    },
    onError: (error) => notify.error(errorMessage(error)),
  });

  const recalculateMutation = useMutation({
    mutationFn: adminService.recalculateRanks,
    onSuccess: (result) => {
      notify.success(`Recalculated ranks for ${result.updated} affiliate(s).`);
      invalidate();
    },
    onError: (error) => notify.error(errorMessage(error)),
  });

  const openCreate = () => {
    setEditing(null);
    reset(defaults);
    setFormOpen(true);
  };

  const openEdit = (rank: RankTier) => {
    setEditing(rank);
    reset({
      name: rank.name,
      slug: rank.slug,
      minSales: rank.minSales,
      sortOrder: rank.sortOrder,
      isActive: rank.isActive,
    });
    setFormOpen(true);
  };

  const onSubmit = (values: FormValues) => {
    saveMutation.mutate({
      name: values.name.trim(),
      slug: slugify(values.slug),
      minSales: values.minSales,
      sortOrder: values.sortOrder,
      isActive: values.isActive,
    });
  };

  const columns: Column<RankTier>[] = [
    {
      key: 'rank',
      header: 'Rank',
      cell: (rank) => (
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-600 dark:bg-brand-950 dark:text-brand-300">
            <Award className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block truncate font-medium text-slate-900 dark:text-white">{rank.name}</span>
            <span className="block truncate text-xs text-slate-400 dark:text-slate-500">{rank.slug}</span>
          </span>
        </div>
      ),
    },
    {
      key: 'minSales',
      header: 'Minimum sales',
      cell: (rank) => (
        <span className="whitespace-nowrap font-semibold">{formatCurrency(rank.minSales, 'PKR')}</span>
      ),
    },
    {
      key: 'sortOrder',
      header: 'Order',
      cell: (rank) => rank.sortOrder,
      hiddenOnMobile: true,
    },
    {
      key: 'status',
      header: 'Status',
      cell: (rank) => <StatusBadge status={rank.isActive ? 'active' : 'suspended'} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      cell: (rank) => (
        <div className="flex flex-wrap items-center gap-1">
          <Button variant="outline" size="sm" onClick={() => openEdit(rank)}>
            <Pencil className="h-3.5 w-3.5" /> Edit
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
            onClick={() => setDeleting(rank)}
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
        title="Ranks"
        description="Reward affiliates for personal sales volume. Ranks update automatically when a referred order is paid or refunded."
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => recalculateMutation.mutate()}
              loading={recalculateMutation.isPending}
            >
              <RefreshCw className="h-4 w-4" /> Recalculate
            </Button>
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" /> New rank
            </Button>
          </>
        }
      />

      <InfoNote tone="info">
        Ranks are based on <strong>personal sales</strong> — the total value of paid orders referred by the affiliate.
        An affiliate holds the highest active tier whose minimum sales they have reached.
      </InfoNote>

      <Card>
        <CardHeader
          title="Rank ladder"
          description={ranksQuery.data ? `${ranksQuery.data.length} rank(s) configured` : undefined}
        />
        <CardBody>
          {ranksQuery.isError ? (
            <ErrorState
              message={errorMessage(ranksQuery.error)}
              onRetry={() => void ranksQuery.refetch()}
            />
          ) : (
            <DataTable
              columns={columns}
              data={ranksQuery.data ?? []}
              rowKey={(rank) => rank.id}
              isLoading={ranksQuery.isLoading}
              caption="Affiliate rank tiers"
              emptyTitle="No ranks yet"
              emptyDescription="Create your first rank to start rewarding affiliates for their sales."
            />
          )}
        </CardBody>
      </Card>

      <Modal
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        title={editing ? 'Edit rank' : 'New rank'}
        description="Set the minimum personal sales needed to reach this rank."
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => {
                setFormOpen(false);
                setEditing(null);
              }}
            >
              Cancel
            </Button>
            <Button
              onClick={() => void handleSubmit(onSubmit)()}
              loading={saveMutation.isPending}
            >
              {editing ? 'Save changes' : 'Create rank'}
            </Button>
          </>
        }
      >
        <form className="space-y-4" onSubmit={handleSubmit(onSubmit)}>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Rank name" htmlFor="rank-name" required error={errors.name?.message}>
              <Input
                id="rank-name"
                {...register('name')}
                placeholder="e.g. Gold"
                onBlur={() => {
                  if (!slugValue) setValue('slug', slugify(nameValue || ''));
                }}
              />
            </FormField>
            <FormField
              label="Slug"
              htmlFor="rank-slug"
              required
              error={errors.slug?.message}
              hint="Lowercase identifier used by the API."
            >
              <Input id="rank-slug" {...register('slug')} placeholder="gold" />
            </FormField>
            <FormField
              label="Minimum sales (PKR)"
              htmlFor="rank-min-sales"
              required
              error={errors.minSales?.message}
              hint="Paid order value required to reach this rank."
            >
              <Input
                id="rank-min-sales"
                type="number"
                min="0"
                step="0.01"
                {...register('minSales', { valueAsNumber: true })}
              />
            </FormField>
            <FormField
              label="Sort order"
              htmlFor="rank-sort-order"
              required
              error={errors.sortOrder?.message}
            >
              <Input id="rank-sort-order" type="number" min="0" step="1" {...register('sortOrder', { valueAsNumber: true })} />
            </FormField>
          </div>
          <Checkbox label="Active (affiliates can be ranked here)" {...register('isActive')} />
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete rank"
        message={
          deleting
            ? `Delete the ${deleting.name} rank? Affiliates assigned to it will be recalculated against the remaining ranks.`
            : ''
        }
        confirmLabel="Delete rank"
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
