/** Super admin screen: download a full copy of the platform's data. */
import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { FormField, Input } from '@/components/ui/FormField';
import { InfoNote, PageHeader } from '@/components/ui/Misc';
import { ErrorState } from '@/components/ui/States';
import { adminService } from '@/services/adminService';
import { errorMessage } from '@/services/errors';
import type { AuditLog } from '@/types';
import { formatDate } from '@/utils/format';
import { notify } from '@/utils/toast';

export default function AdminBackupsPage() {
  const queryClient = useQueryClient();
  const [password, setPassword] = useState('');
  const history = useQuery({
    queryKey: ['admin', 'backups'],
    queryFn: () => adminService.auditLogs({ search: 'backup.downloaded', page: 1, pageSize: 10 }),
  });

  const create = useMutation({
    mutationFn: adminService.downloadBackup,
    onSuccess: async (file) => {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(file);
      const stamp = new Date().toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-');
      link.download = `skilltree-backup-${stamp}.tar.gz`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
      setPassword('');
      notify.success('Backup downloaded.');
      await queryClient.invalidateQueries({ queryKey: ['admin', 'backups'] });
    },
    onError: (error) => notify.error(errorMessage(error)),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!password) notify.error('Enter your password.');
    else create.mutate(password);
  };

  const columns: Column<AuditLog>[] = [
    { key: 'when', header: 'Downloaded', cell: (row) => formatDate(row.timestamp, true) },
    { key: 'who', header: 'By', cell: (row) => row.actor },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Super admin"
        title="Backups"
        description="Download the database and all uploaded files as one archive. Nothing is stored on the server."
      />

      <InfoNote tone="warning">
        <p className="flex items-start gap-2">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          A backup contains members' personal data. Keep it somewhere private. It does not contain the server's
          encryption key, which is needed to read KYC records after a restore.
        </p>
      </InfoNote>

      <Card>
        <CardHeader title="Create backup" description="Confirm your password to prepare and download it." />
        <CardBody>
          <form className="flex max-w-xl flex-col gap-3 sm:flex-row sm:items-end" onSubmit={submit} noValidate>
            <div className="flex-1">
              <FormField label="Your password" htmlFor="backup-password" required>
                <Input
                  id="backup-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </FormField>
            </div>
            <Button type="submit" loading={create.isPending}>
              <Download className="h-4 w-4" aria-hidden="true" /> Create backup
            </Button>
          </form>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Recent backups" description="Who downloaded a backup, from the audit log." />
        <CardBody>
          {history.isError ? (
            <ErrorState message={errorMessage(history.error)} onRetry={() => void history.refetch()} />
          ) : (
            <DataTable
              columns={columns}
              data={history.data?.items ?? []}
              rowKey={(row) => row.id}
              isLoading={history.isLoading}
              caption="Recent backups"
              emptyTitle="No backups yet"
              emptyDescription="Downloads will be listed here."
            />
          )}
        </CardBody>
      </Card>
    </div>
  );
}
