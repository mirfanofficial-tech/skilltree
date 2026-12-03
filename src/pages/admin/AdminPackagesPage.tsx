import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp, Pencil, Plus } from 'lucide-react';
import type { Package, PackageStatus } from '@/types';
import { adminService } from '@/services/adminService';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Card, CardBody } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { PageHeader, SearchInput } from '@/components/ui/Misc';
import { ErrorState } from '@/components/ui/States';
import { Pagination } from '@/components/ui/Pagination';
import { Tabs, type TabItem } from '@/components/ui/Tabs';
import { useDebounce } from '@/hooks/useDebounce';
import { notify } from '@/utils/toast';
import { formatCurrency } from '@/utils/format';

type StatusFilter = PackageStatus | 'all';
type StatusChange = { id: string; name: string; status: PackageStatus };

const tabs: TabItem<StatusFilter>[] = [
  { id: 'active', label: 'Active' },
  { id: 'inactive', label: 'Inactive' },
  { id: 'all', label: 'All' },
];

const PAGE_SIZE = 10;

export default function AdminPackagesPage() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('active');
  const [statusChange, setStatusChange] = useState<StatusChange | null>(null);
  const debouncedSearch = useDebounce(search);

  useEffect(() => setPage(1), [debouncedSearch, status]);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['admin', 'packages', { page, pageSize: PAGE_SIZE, search: debouncedSearch, status }],
    queryFn: () =>
      adminService.packages({
        page,
        pageSize: PAGE_SIZE,
        search: debouncedSearch || undefined,
        status: status === 'all' ? undefined : status,
      }),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status: nextStatus }: StatusChange) => adminService.setPackageStatus(id, nextStatus),
    onSuccess: (_result, variables) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'packages'] });
      queryClient.invalidateQueries({ queryKey: ['catalog'] });
      notify.success(`Package ${variables.status === 'active' ? 'activated' : 'deactivated'}.`);
    },
    onError: (err: Error) => notify.error(err.message || 'Could not update the package status.'),
  });

  const reorderMutation = useMutation({
    mutationFn: (ids: string[]) => adminService.reorderPackages(ids),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'packages'] });
      queryClient.invalidateQueries({ queryKey: ['catalog'] });
      notify.success('Package order updated.');
    },
    onError: (err: Error) => notify.error(err.message || 'Could not reorder packages.'),
  });

  const packages = data?.items ?? [];

  const handleReorder = (pkg: Package, direction: -1 | 1) => {
    const ids = packages.map((item) => item.id);
    const from = ids.indexOf(pkg.id);
    const to = from + direction;
    if (from < 0 || to < 0 || to >= ids.length) return;
    [ids[from], ids[to]] = [ids[to], ids[from]];
    reorderMutation.mutate(ids);
  };

  const columns: Column<Package>[] = [
    {
      key: 'name',
      header: 'Name',
      cell: (row) => (
        <div className="min-w-0">
          <Link
            to={`/admin/packages/${row.id}/edit`}
            className="font-medium text-slate-900 hover:text-brand-600 hover:underline dark:text-white dark:hover:text-brand-300"
          >
            {row.name}
          </Link>
          <p className="truncate text-xs text-slate-500 dark:text-slate-400">/{row.slug}</p>
          {row.featured && (
            <Badge variant="brand" className="mt-1">
              Featured
            </Badge>
          )}
          {row.networkMarketing && (
            <Badge variant="success" className="mt-1 ml-1">
              Network marketing
            </Badge>
          )}
        </div>
      ),
    },
    {
      key: 'price',
      header: 'Price',
      cell: (row) => <span className="whitespace-nowrap">{formatCurrency(row.price, row.currency)}</span>,
    },
    {
      key: 'commission',
      header: 'Commission',
      cell: (row) => <span className="font-medium text-brand-700 dark:text-brand-300">{row.commissionPercent}%</span>,
      hiddenOnMobile: true,
    },
    {
      key: 'teamCommission',
      header: 'Team %',
      cell: (row) =>
        row.teamCommissionPercent > 0 ? (
          <span className="font-medium text-brand-700 dark:text-brand-300">{row.teamCommissionPercent}%</span>
        ) : (
          <span className="text-xs text-slate-400 dark:text-slate-500">Off</span>
        ),
      hiddenOnMobile: true,
    },
    {
      key: 'courses',
      header: 'Courses',
      cell: (row) => row.courses.length,
      hiddenOnMobile: true,
    },
    { key: 'status', header: 'Status', cell: (row) => <StatusBadge status={row.status} /> },
    {
      key: 'order',
      header: 'Order',
      cell: (row) => {
        const index = packages.findIndex((item) => item.id === row.id);
        return (
          <div className="flex items-center gap-1">
            <span className="w-5 text-center text-xs text-slate-500 dark:text-slate-400">{row.sortOrder}</span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={`Move ${row.name} up`}
              disabled={index <= 0 || reorderMutation.isPending}
              onClick={() => handleReorder(row, -1)}
            >
              <ArrowUp className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={`Move ${row.name} down`}
              disabled={index < 0 || index >= packages.length - 1 || reorderMutation.isPending}
              onClick={() => handleReorder(row, 1)}
            >
              <ArrowDown className="h-4 w-4" />
            </Button>
          </div>
        );
      },
      hiddenOnMobile: true,
    },
    {
      key: 'actions',
      header: 'Actions',
      cell: (row) => (
        <div className="flex flex-wrap items-center gap-1">
          <Link to={`/admin/packages/${row.id}/edit`} className={buttonClasses('outline', 'sm')}>
            <Pencil className="h-3.5 w-3.5" /> Edit
          </Link>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setStatusChange({ id: row.id, name: row.name, status: row.status })}
          >
            {row.status === 'active' ? 'Deactivate' : 'Activate'}
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administration"
        title="Packages"
        description="Manage bundles, prices and per-package affiliate commissions."
        actions={
          <Link to="/admin/packages/new" className={buttonClasses('primary', 'md')}>
            <Plus className="h-4 w-4" /> New package
          </Link>
        }
      />

      <Card>
        <CardBody className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <Tabs tabs={tabs} value={status} onChange={setStatus} />
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search packages…"
              className="w-full sm:w-72"
            />
          </div>

          {isError ? (
            <ErrorState
              message={error instanceof Error ? error.message : 'We could not load packages.'}
              onRetry={() => void refetch()}
            />
          ) : (
            <>
              <DataTable
                columns={columns}
                data={packages}
                isLoading={isLoading}
                rowKey={(row) => row.id}
                caption="Admin package list"
                emptyTitle={search || status !== 'all' ? 'No matching packages' : 'No packages yet'}
                emptyDescription="Try a different filter, or create a new package to get started."
                emptyAction={
                  <Link to="/admin/packages/new" className={buttonClasses('primary', 'sm')}>
                    <Plus className="h-4 w-4" /> New package
                  </Link>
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

      <ConfirmDialog
        open={statusChange !== null}
        title={statusChange?.status === 'active' ? 'Deactivate package?' : 'Activate package?'}
        message={
          statusChange
            ? `"${statusChange.name}" will ${statusChange.status === 'active' ? 'no longer be available for purchase' : 'become available for purchase'}. Existing orders are not affected.`
            : ''
        }
        confirmLabel={statusChange?.status === 'active' ? 'Deactivate' : 'Activate'}
        loading={statusMutation.isPending}
        onConfirm={() => {
          if (statusChange) statusMutation.mutate(statusChange);
          setStatusChange(null);
        }}
        onCancel={() => setStatusChange(null)}
      />
    </div>
  );
}
