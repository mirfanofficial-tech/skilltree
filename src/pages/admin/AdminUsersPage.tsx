/**
 * Admin user directory: search, filter and manage account status.
 */
import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { FormField, Select } from '@/components/ui/FormField';
import { CopyButton, PageHeader, SearchInput } from '@/components/ui/Misc';
import { Modal } from '@/components/ui/Modal';
import { Pagination } from '@/components/ui/Pagination';
import { ErrorState } from '@/components/ui/States';
import { Tabs, type TabItem } from '@/components/ui/Tabs';
import { useDebounce } from '@/hooks/useDebounce';
import { adminService } from '@/services/adminService';
import { errorMessage } from '@/services/errors';
import type { Role, User, UserStatus } from '@/types';
import { formatDate, gradientFor, initials, titleCase } from '@/utils/format';
import { notify } from '@/utils/toast';

type RoleFilter = Role | 'all';
type StatusFilter = UserStatus | 'all';

interface StatusChange {
  user: User;
  status: UserStatus;
}

const PAGE_SIZE = 10;

const statusTabs: TabItem<StatusFilter>[] = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'suspended', label: 'Suspended' },
  { id: 'pending', label: 'Pending' },
];

function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="mt-1 break-words text-sm text-slate-800 dark:text-slate-100">{children}</dd>
    </div>
  );
}

export default function AdminUsersPage() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [role, setRole] = useState<RoleFilter>('all');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [selected, setSelected] = useState<User | null>(null);
  const [confirm, setConfirm] = useState<StatusChange | null>(null);
  const debouncedSearch = useDebounce(search);

  const usersQuery = useQuery({
    queryKey: ['admin', 'users', { page, pageSize: PAGE_SIZE, search: debouncedSearch, role, status }],
    queryFn: () =>
      adminService.users({
        page,
        pageSize: PAGE_SIZE,
        search: debouncedSearch || undefined,
        role: role === 'all' ? undefined : role,
        status: status === 'all' ? undefined : status,
      }),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, nextStatus }: { id: string; nextStatus: UserStatus }) =>
      adminService.setUserStatus(id, nextStatus),
    onSuccess: (updated) => {
      notify.success(`Account ${updated.status}.`);
      // Status changes also affect dashboard totals and the audit log.
      void queryClient.invalidateQueries({ queryKey: ['admin'] });
      setSelected(null);
      setConfirm(null);
    },
    onError: (error) => notify.error(errorMessage(error)),
  });

  const confirmStatusChange = () => {
    if (!confirm) return;
    statusMutation.mutate({ id: confirm.user.id, nextStatus: confirm.status });
  };

  const columns: Column<User>[] = [
    {
      key: 'user',
      header: 'User',
      cell: (user) => (
        <button
          type="button"
          onClick={() => setSelected(user)}
          className="flex items-center gap-3 rounded-lg text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
          aria-label={`View details for ${user.name}`}
        >
          <span
            className={clsx(
              'flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-xs font-bold text-white',
              gradientFor(user.id),
            )}
          >
            {initials(user.name) || '?'}
          </span>
          <span className="min-w-0">
            <span className="block truncate font-medium text-slate-900 dark:text-white">{user.name}</span>
            <span className="block truncate text-xs text-slate-400 dark:text-slate-500">{user.id}</span>
          </span>
        </button>
      ),
    },
    {
      key: 'email',
      header: 'Email',
      cell: (user) => (
        <a
          href={`mailto:${user.email}`}
          className="text-slate-600 hover:text-brand-600 hover:underline dark:text-slate-300 dark:hover:text-brand-300"
        >
          {user.email}
        </a>
      ),
    },
    {
      key: 'roles',
      header: 'Roles',
      cell: (user) => (
        <div className="flex flex-wrap gap-1">
          {user.roles.map((item) => (
            <Badge
              key={item}
              variant={item === 'admin' ? 'brand' : item === 'affiliate' ? 'info' : 'neutral'}
            >
              {titleCase(item)}
            </Badge>
          ))}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (user) => <StatusBadge status={user.status} />,
    },
    {
      key: 'joined',
      header: 'Joined',
      cell: (user) => <span className="whitespace-nowrap">{formatDate(user.createdAt)}</span>,
      hiddenOnMobile: true,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administration"
        title="Users"
        description="Review accounts and activate or suspend access when needed."
      />

      <Card>
        <CardHeader
          title="All users"
          description={usersQuery.data ? `${usersQuery.data.total} account(s) found` : undefined}
          action={
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <SearchInput
                value={search}
                onChange={(value) => {
                  setSearch(value);
                  setPage(1);
                }}
                placeholder="Search name or email"
                className="w-full sm:w-64"
              />
              <FormField label="Role" htmlFor="user-role-filter" className="w-full sm:w-40">
                <Select
                  id="user-role-filter"
                  value={role}
                  onChange={(event) => {
                    setRole(event.target.value as RoleFilter);
                    setPage(1);
                  }}
                >
                  <option value="all">All roles</option>
                  <option value="student">Student</option>
                  <option value="affiliate">Affiliate</option>
                  <option value="admin">Admin</option>
                </Select>
              </FormField>
            </div>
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

          {usersQuery.isError ? (
            <ErrorState message={errorMessage(usersQuery.error)} onRetry={() => void usersQuery.refetch()} />
          ) : (
            <>
              <DataTable
                columns={columns}
                data={usersQuery.data?.items ?? []}
                rowKey={(user) => user.id}
                isLoading={usersQuery.isLoading}
                onRowClick={setSelected}
                caption="User accounts"
                emptyTitle="No users found"
                emptyDescription="Try a different search term or status filter."
              />
              <Pagination
                page={usersQuery.data?.page ?? page}
                pageSize={usersQuery.data?.pageSize ?? PAGE_SIZE}
                total={usersQuery.data?.total ?? 0}
                onPageChange={setPage}
              />
            </>
          )}
        </CardBody>
      </Card>

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title="User details"
        description={selected ? selected.name : undefined}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setSelected(null)}>
              Close
            </Button>
            {selected &&
              (selected.status === 'active' ? (
                <Button variant="danger" onClick={() => setConfirm({ user: selected, status: 'suspended' })}>
                  Suspend account
                </Button>
              ) : (
                <Button onClick={() => setConfirm({ user: selected, status: 'active' })}>
                  Activate account
                </Button>
              ))}
          </>
        }
      >
        {selected && (
          <dl className="grid gap-5 sm:grid-cols-2">
            <DetailRow label="Email">
              <a href={`mailto:${selected.email}`} className="text-brand-600 hover:underline dark:text-brand-300">
                {selected.email}
              </a>
            </DetailRow>
            <DetailRow label="Roles">
              <div className="flex flex-wrap gap-1">
                {selected.roles.map((item) => (
                  <Badge key={item} variant="neutral">
                    {titleCase(item)}
                  </Badge>
                ))}
              </div>
            </DetailRow>
            <DetailRow label="Status">
              <StatusBadge status={selected.status} />
            </DetailRow>
            <DetailRow label="Email verified">{selected.emailVerified ? 'Yes' : 'No'}</DetailRow>
            <DetailRow label="Joined">{formatDate(selected.createdAt, true)}</DetailRow>
            <DetailRow label="User ID">
              <div className="flex flex-wrap items-center gap-2">
                <code className="rounded bg-slate-100 px-2 py-0.5 text-xs dark:bg-slate-800">{selected.id}</code>
                <CopyButton value={selected.id} label="Copy ID" />
              </div>
            </DetailRow>
          </dl>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(confirm)}
        title={confirm?.status === 'active' ? 'Activate account' : 'Suspend account'}
        message={
          confirm
            ? confirm.status === 'active'
              ? `Restore full access for ${confirm.user.name}?`
              : `Suspend ${confirm.user.name}? They will not be able to sign in until reactivated.`
            : ''
        }
        confirmLabel={confirm?.status === 'active' ? 'Activate' : 'Suspend'}
        tone={confirm?.status === 'active' ? 'primary' : 'danger'}
        loading={statusMutation.isPending}
        onConfirm={confirmStatusChange}
        onCancel={() => setConfirm(null)}
      />
    </div>
  );
}
