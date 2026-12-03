/** Super admin screen: define roles and decide who administers the platform. */
import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { Checkbox, FormField, Input, Select } from '@/components/ui/FormField';
import { Modal } from '@/components/ui/Modal';
import { PageHeader } from '@/components/ui/Misc';
import { ErrorState } from '@/components/ui/States';
import { Tabs, type TabItem } from '@/components/ui/Tabs';
import { useAuth } from '@/hooks/useAuth';
import { errorMessage } from '@/services/errors';
import { roleService } from '@/services/roleService';
import type { AdminRole, AdminRoleInput, StaffInput, StaffMember } from '@/types';
import { PERMISSION_SECTIONS } from '@/utils/permissions';
import { notify } from '@/utils/toast';

type Tab = 'roles' | 'staff';
const TABS: TabItem<Tab>[] = [
  { id: 'roles', label: 'Roles & permissions' },
  { id: 'staff', label: 'Administrators' },
];
const SUPER = 'super';

type RoleForm = AdminRoleInput & { id?: string };
type StaffForm = { id?: string; name: string; email: string; password: string; access: string };

export default function AdminRolesPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>('roles');
  const [roleForm, setRoleForm] = useState<RoleForm | null>(null);
  const [staffForm, setStaffForm] = useState<StaffForm | null>(null);
  const [removing, setRemoving] = useState<{ kind: Tab; id: string; name: string } | null>(null);

  const roles = useQuery({ queryKey: ['admin', 'roles'], queryFn: roleService.roles });
  const staff = useQuery({ queryKey: ['admin', 'staff'], queryFn: roleService.staff });

  const done = async (message: string) => {
    notify.success(message);
    setRoleForm(null);
    setStaffForm(null);
    setRemoving(null);
    await queryClient.invalidateQueries({ queryKey: ['admin'] });
  };
  const failed = (error: unknown) => notify.error(errorMessage(error));

  const saveRole = useMutation({
    mutationFn: ({ id, ...payload }: RoleForm) =>
      id ? roleService.updateRole(id, payload) : roleService.createRole(payload),
    onSuccess: () => done('Role saved.'),
    onError: failed,
  });
  const saveStaff = useMutation({
    mutationFn: (form: StaffForm) => {
      const access = {
        isSuperAdmin: form.access === SUPER,
        roleId: form.access === SUPER ? null : form.access,
      };
      if (form.id) return roleService.changeStaff(form.id, access);
      const payload: StaffInput = { ...access, name: form.name.trim(), email: form.email.trim(), password: form.password };
      return roleService.addStaff(payload);
    },
    onSuccess: () => done('Administrator saved.'),
    onError: failed,
  });
  const remove = useMutation({
    mutationFn: (item: { kind: Tab; id: string }) =>
      item.kind === 'roles' ? roleService.deleteRole(item.id) : roleService.removeStaff(item.id),
    onSuccess: () => done('Removed.'),
    onError: (error) => {
      setRemoving(null);
      failed(error);
    },
  });

  const toggle = (section: string, action: 'view' | 'manage', checked: boolean) =>
    setRoleForm((form) => {
      if (!form) return form;
      const next = new Set(form.permissions);
      if (checked) {
        next.add(`${section}.${action}`);
        if (action === 'manage') next.add(`${section}.view`);
      } else {
        next.delete(`${section}.${action}`);
        if (action === 'view') next.delete(`${section}.manage`);
      }
      return { ...form, permissions: [...next] };
    });

  const submitRole = (event?: FormEvent) => {
    event?.preventDefault();
    if (!roleForm) return;
    if (roleForm.name.trim().length < 2) notify.error('Give the role a name.');
    else saveRole.mutate(roleForm);
  };
  const submitStaff = (event?: FormEvent) => {
    event?.preventDefault();
    if (!staffForm) return;
    if (!staffForm.access) notify.error('Choose the access level.');
    else if (!staffForm.id && !/^\S+@\S+\.\S+$/.test(staffForm.email.trim())) notify.error('Enter a valid email.');
    else saveStaff.mutate(staffForm);
  };

  const actions = (onEdit: () => void, onRemove: () => void, name: string, disabled = false) => (
    <div className="flex flex-wrap gap-1">
      <Button variant="outline" size="sm" onClick={onEdit} disabled={disabled} aria-label={`Edit ${name}`}>
        <Pencil className="h-3.5 w-3.5" /> Edit
      </Button>
      <Button
        variant="ghost"
        size="sm"
        className="text-rose-600 dark:text-rose-400"
        onClick={onRemove}
        disabled={disabled}
        aria-label={`Remove ${name}`}
      >
        <Trash2 className="h-3.5 w-3.5" /> Remove
      </Button>
    </div>
  );

  const roleColumns: Column<AdminRole>[] = [
    {
      key: 'name',
      header: 'Role',
      cell: (row) => (
        <span>
          <span className="block font-medium text-slate-900 dark:text-white">{row.name}</span>
          <span className="text-xs text-slate-500 dark:text-slate-400">{row.description}</span>
        </span>
      ),
    },
    {
      key: 'access',
      header: 'Access',
      cell: (row) => (
        <span className="flex max-w-md flex-wrap gap-1">
          {PERMISSION_SECTIONS.filter((section) => row.permissions.includes(`${section.key}.view`)).map((section) => (
            <Badge key={section.key} variant={row.permissions.includes(`${section.key}.manage`) ? 'brand' : 'neutral'}>
              {section.label}
              {section.manage && !row.permissions.includes(`${section.key}.manage`) ? ' (view)' : ''}
            </Badge>
          ))}
          {row.permissions.length === 0 && 'No access'}
        </span>
      ),
    },
    { key: 'members', header: 'People', cell: (row) => row.members, hiddenOnMobile: true },
    {
      key: 'actions',
      header: 'Actions',
      cell: (row) =>
        actions(
          () => setRoleForm({ id: row.id, name: row.name, description: row.description, permissions: row.permissions }),
          () => setRemoving({ kind: 'roles', id: row.id, name: row.name }),
          row.name,
        ),
    },
  ];

  const staffColumns: Column<StaffMember>[] = [
    { key: 'name', header: 'Name', cell: (row) => <span className="font-medium">{row.name}</span> },
    { key: 'email', header: 'Email', cell: (row) => row.email, hiddenOnMobile: true },
    {
      key: 'role',
      header: 'Access',
      cell: (row) =>
        row.isSuperAdmin ? <Badge variant="success">Super admin</Badge> : (row.roleName ?? 'No role (no access)'),
    },
    { key: 'status', header: 'Status', cell: (row) => <StatusBadge status={row.status} />, hiddenOnMobile: true },
    {
      key: 'actions',
      header: 'Actions',
      cell: (row) =>
        row.id === user?.id ? (
          <span className="text-xs text-slate-500">This is you</span>
        ) : (
          actions(
            () =>
              setStaffForm({
                id: row.id,
                name: row.name,
                email: row.email,
                password: '',
                access: row.isSuperAdmin ? SUPER : (row.roleId ?? ''),
              }),
            () => setRemoving({ kind: 'staff', id: row.id, name: row.name }),
            row.name,
          )
        ),
    },
  ];

  const active = tab === 'roles' ? roles : staff;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Super admin"
        title="Roles & administrators"
        description="Decide what each administrator can see and change."
        actions={
          <Button
            size="sm"
            onClick={() =>
              tab === 'roles'
                ? setRoleForm({ name: '', description: '', permissions: [] })
                : setStaffForm({ name: '', email: '', password: '', access: '' })
            }
          >
            <Plus className="h-4 w-4" /> {tab === 'roles' ? 'New role' : 'Add administrator'}
          </Button>
        }
      />
      <Card>
        <CardBody className="space-y-4">
          <Tabs tabs={TABS} value={tab} onChange={setTab} />
          {active.isError ? (
            <ErrorState message={errorMessage(active.error)} onRetry={() => void active.refetch()} />
          ) : tab === 'roles' ? (
            <DataTable
              columns={roleColumns}
              data={roles.data ?? []}
              rowKey={(row) => row.id}
              isLoading={roles.isLoading}
              caption="Admin roles"
              emptyTitle="No roles yet"
              emptyDescription="Create a role, then add administrators to it."
            />
          ) : (
            <DataTable
              columns={staffColumns}
              data={staff.data ?? []}
              rowKey={(row) => row.id}
              isLoading={staff.isLoading}
              caption="Administrators"
            />
          )}
        </CardBody>
      </Card>

      <Modal
        open={Boolean(roleForm)}
        onClose={() => setRoleForm(null)}
        size="lg"
        title={roleForm?.id ? 'Edit role' : 'New role'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setRoleForm(null)}>
              Cancel
            </Button>
            <Button onClick={() => submitRole()} loading={saveRole.isPending}>
              Save role
            </Button>
          </>
        }
      >
        {roleForm && (
          <form className="space-y-4" onSubmit={submitRole} noValidate>
            <FormField label="Role name" htmlFor="role-name" required>
              <Input
                id="role-name"
                maxLength={80}
                value={roleForm.name}
                onChange={(event) => setRoleForm({ ...roleForm, name: event.target.value })}
              />
            </FormField>
            <FormField label="Description" htmlFor="role-description">
              <Input
                id="role-description"
                maxLength={300}
                value={roleForm.description}
                onChange={(event) => setRoleForm({ ...roleForm, description: event.target.value })}
              />
            </FormField>
            <fieldset className="divide-y divide-slate-100 dark:divide-slate-800">
              <legend className="pb-2 text-sm font-semibold">Permissions</legend>
              {PERMISSION_SECTIONS.map((section) => (
                <div key={section.key} className="grid grid-cols-[1fr_auto_auto] items-center gap-4 py-2 text-sm">
                  <span>{section.label}</span>
                  <Checkbox
                    label="View"
                    aria-label={`View ${section.label}`}
                    id={`perm-${section.key}-view`}
                    checked={roleForm.permissions.includes(`${section.key}.view`)}
                    onChange={(event) => toggle(section.key, 'view', event.target.checked)}
                  />
                  <span className="w-24">
                    {section.manage && (
                      <Checkbox
                        label="Manage"
                        aria-label={`Manage ${section.label}`}
                        id={`perm-${section.key}-manage`}
                        checked={roleForm.permissions.includes(`${section.key}.manage`)}
                        onChange={(event) => toggle(section.key, 'manage', event.target.checked)}
                      />
                    )}
                  </span>
                </div>
              ))}
            </fieldset>
          </form>
        )}
      </Modal>

      <Modal
        open={Boolean(staffForm)}
        onClose={() => setStaffForm(null)}
        title={staffForm?.id ? `Change access: ${staffForm.name}` : 'Add administrator'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setStaffForm(null)}>
              Cancel
            </Button>
            <Button onClick={() => submitStaff()} loading={saveStaff.isPending}>
              Save
            </Button>
          </>
        }
      >
        {staffForm && (
          <form className="space-y-4" onSubmit={submitStaff} noValidate>
            {!staffForm.id && (
              <>
                <FormField label="Email" htmlFor="staff-email" required>
                  <Input
                    id="staff-email"
                    type="email"
                    value={staffForm.email}
                    onChange={(event) => setStaffForm({ ...staffForm, email: event.target.value })}
                  />
                </FormField>
                <FormField label="Name" htmlFor="staff-name" hint="Needed only for a new account.">
                  <Input
                    id="staff-name"
                    maxLength={120}
                    value={staffForm.name}
                    onChange={(event) => setStaffForm({ ...staffForm, name: event.target.value })}
                  />
                </FormField>
                <FormField
                  label="Password"
                  htmlFor="staff-password"
                  hint="Needed only for a new account, at least 8 characters. Existing members keep theirs."
                >
                  <Input
                    id="staff-password"
                    type="password"
                    autoComplete="new-password"
                    value={staffForm.password}
                    onChange={(event) => setStaffForm({ ...staffForm, password: event.target.value })}
                  />
                </FormField>
              </>
            )}
            <FormField label="Access" htmlFor="staff-access" required>
              <Select
                id="staff-access"
                value={staffForm.access}
                onChange={(event) => setStaffForm({ ...staffForm, access: event.target.value })}
              >
                <option value="">Choose…</option>
                {(roles.data ?? []).map((role) => (
                  <option key={role.id} value={role.id}>
                    {role.name}
                  </option>
                ))}
                <option value={SUPER}>Super admin (everything)</option>
              </Select>
            </FormField>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(removing)}
        title={removing?.kind === 'roles' ? 'Delete role' : 'Remove administrator'}
        message={
          removing?.kind === 'roles'
            ? `Delete the role "${removing.name}"?`
            : `Remove admin access for ${removing?.name}? Their member account stays.`
        }
        confirmLabel="Remove"
        tone="danger"
        loading={remove.isPending}
        onConfirm={() => {
          if (removing) remove.mutate(removing);
        }}
        onCancel={() => setRemoving(null)}
      />
    </div>
  );
}
