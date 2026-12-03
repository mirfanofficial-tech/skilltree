/**
 * Read-only audit trail of administrative actions.
 */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Badge } from '@/components/ui/Badge';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { PageHeader, SearchInput } from '@/components/ui/Misc';
import { Pagination } from '@/components/ui/Pagination';
import { ErrorState } from '@/components/ui/States';
import { useDebounce } from '@/hooks/useDebounce';
import { adminService } from '@/services/adminService';
import { errorMessage } from '@/services/errors';
import type { AuditLog } from '@/types';
import { formatDate, titleCase } from '@/utils/format';

const PAGE_SIZE = 10;

export default function AdminAuditLogPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search);

  const logsQuery = useQuery({
    queryKey: ['admin', 'audit-logs', { page, pageSize: PAGE_SIZE, search: debouncedSearch }],
    queryFn: () => adminService.auditLogs({ page, pageSize: PAGE_SIZE, search: debouncedSearch || undefined }),
  });

  const columns: Column<AuditLog>[] = [
    {
      key: 'timestamp',
      header: 'Timestamp',
      cell: (log) => <span className="whitespace-nowrap">{formatDate(log.timestamp, true)}</span>,
    },
    {
      key: 'actor',
      header: 'Actor',
      cell: (log) => <span className="font-medium text-slate-800 dark:text-slate-100">{log.actor}</span>,
    },
    {
      key: 'action',
      header: 'Action',
      cell: (log) => (
        <code className="rounded bg-slate-100 px-2 py-0.5 text-xs dark:bg-slate-800">{log.action}</code>
      ),
    },
    {
      key: 'entity',
      header: 'Entity',
      cell: (log) => (
        <span>
          <Badge variant="neutral">{titleCase(log.entity)}</Badge>
          {log.entityId && (
            <span className="mt-0.5 block text-xs text-slate-400 dark:text-slate-500">{log.entityId}</span>
          )}
        </span>
      ),
    },
    {
      key: 'details',
      header: 'Details',
      cell: (log) => <span className="text-slate-600 dark:text-slate-300">{log.details || '—'}</span>,
      hiddenOnMobile: true,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administration"
        title="Audit log"
        description="Track who changed what across packages, orders, affiliates and settings."
      />

      <Card>
        <CardHeader
          title="Activity"
          description={logsQuery.data ? `${logsQuery.data.total} event(s) recorded` : undefined}
          action={
            <SearchInput
              value={search}
              onChange={(value) => {
                setSearch(value);
                setPage(1);
              }}
              placeholder="Search actor, action or entity"
              className="w-full sm:w-72"
            />
          }
        />
        <CardBody className="space-y-5">
          {logsQuery.isError ? (
            <ErrorState message={errorMessage(logsQuery.error)} onRetry={() => void logsQuery.refetch()} />
          ) : (
            <>
              <DataTable
                columns={columns}
                data={logsQuery.data?.items ?? []}
                rowKey={(log) => log.id}
                isLoading={logsQuery.isLoading}
                caption="Audit log entries"
                emptyTitle="No activity found"
                emptyDescription="Try a different search term, or check back after an admin action."
              />
              <Pagination
                page={logsQuery.data?.page ?? page}
                pageSize={logsQuery.data?.pageSize ?? PAGE_SIZE}
                total={logsQuery.data?.total ?? 0}
                onPageChange={setPage}
              />
            </>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
