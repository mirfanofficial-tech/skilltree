import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp, Pencil, Plus } from 'lucide-react';
import type { Course, CourseStatus } from '@/types';
import { adminService } from '@/services/adminService';
import { StatusBadge } from '@/components/ui/Badge';
import { buttonClasses } from '@/components/ui/Button';
import { Card, CardBody } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { PageHeader, SearchInput } from '@/components/ui/Misc';
import { ErrorState } from '@/components/ui/States';
import { Pagination } from '@/components/ui/Pagination';
import { Tabs, type TabItem } from '@/components/ui/Tabs';
import { useDebounce } from '@/hooks/useDebounce';
import { notify } from '@/utils/toast';
import { titleCase } from '@/utils/format';

type StatusFilter = CourseStatus | 'all';
type StatusChange = { id: string; title: string; status: CourseStatus };

const tabs: TabItem<StatusFilter>[] = [
  { id: 'all', label: 'All' },
  { id: 'published', label: 'Published' },
  { id: 'draft', label: 'Drafts' },
];

const PAGE_SIZE = 10;

export default function AdminCoursesPage() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [statusChange, setStatusChange] = useState<StatusChange | null>(null);
  const debouncedSearch = useDebounce(search);

  useEffect(() => setPage(1), [debouncedSearch, status]);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['admin', 'courses', { page, pageSize: PAGE_SIZE, search: debouncedSearch, status }],
    queryFn: () =>
      adminService.courses({
        page,
        pageSize: PAGE_SIZE,
        search: debouncedSearch || undefined,
        status: status === 'all' ? undefined : status,
      }),
  });

  const moveMutation = useMutation({
    mutationFn: ({ id, direction }: { id: string; direction: 'up' | 'down' }) => adminService.moveCourse(id, direction),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'courses'] });
      queryClient.invalidateQueries({ queryKey: ['catalog'] });
      notify.success('Course order updated.');
    },
    onError: (err: Error) => notify.error(err.message || 'Could not move the course.'),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status: nextStatus }: StatusChange) => adminService.setCourseStatus(id, nextStatus),
    onSuccess: (_result, variables) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'courses'] });
      queryClient.invalidateQueries({ queryKey: ['catalog'] });
      notify.success(`Course ${variables.status === 'published' ? 'published' : 'moved to drafts'}.`);
    },
    onError: (err: Error) => notify.error(err.message || 'Could not update the course status.'),
  });

  const columns: Column<Course>[] = [
    {
      key: 'title',
      header: 'Title',
      cell: (row) => (
        <div className="min-w-0">
          <Link
            to={`/admin/courses/${row.id}/edit`}
            className="font-medium text-slate-900 hover:text-brand-600 hover:underline dark:text-white dark:hover:text-brand-300"
          >
            {row.title}
          </Link>
          <p className="truncate text-xs text-slate-500 dark:text-slate-400">/{row.slug}</p>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      cell: (row) => row.category,
      hiddenOnMobile: true,
    },
    {
      key: 'level',
      header: 'Level',
      cell: (row) => <span className="capitalize">{titleCase(row.level)}</span>,
      hiddenOnMobile: true,
    },
    { key: 'lessons', header: 'Lessons', cell: (row) => row.lessons.length },
    { key: 'status', header: 'Status', cell: (row) => <StatusBadge status={row.status} /> },
    {
      key: 'order',
      header: 'Order',
      cell: (row) => (
        <div className="flex items-center gap-1">
          <span className="w-5 text-center text-xs text-slate-500 dark:text-slate-400">{row.sortOrder}</span>
          <button
            type="button"
            aria-label={`Move ${row.title} up`}
            disabled={moveMutation.isPending}
            onClick={() => moveMutation.mutate({ id: row.id, direction: 'up' })}
            className={buttonClasses('ghost', 'sm')}
          >
            <ArrowUp className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label={`Move ${row.title} down`}
            disabled={moveMutation.isPending}
            onClick={() => moveMutation.mutate({ id: row.id, direction: 'down' })}
            className={buttonClasses('ghost', 'sm')}
          >
            <ArrowDown className="h-4 w-4" />
          </button>
        </div>
      ),
      hiddenOnMobile: true,
    },
    {
      key: 'actions',
      header: 'Actions',
      cell: (row) => (
        <div className="flex flex-wrap items-center gap-1">
          <Link to={`/admin/courses/${row.id}/edit`} className={buttonClasses('outline', 'sm')}>
            <Pencil className="h-3.5 w-3.5" /> Edit
          </Link>
          <button
            type="button"
            onClick={() => setStatusChange({ id: row.id, title: row.title, status: row.status })}
            className={buttonClasses('ghost', 'sm')}
          >
            {row.status === 'published' ? 'Unpublish' : 'Publish'}
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administration"
        title="Courses"
        description="Manage course content and lessons. Use the arrows to change the order courses appear in on the website."
        actions={
          <Link to="/admin/courses/new" className={buttonClasses('primary', 'md')}>
            <Plus className="h-4 w-4" /> New course
          </Link>
        }
      />

      <Card>
        <CardBody className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <Tabs tabs={tabs} value={status} onChange={setStatus} />
            <SearchInput value={search} onChange={setSearch} placeholder="Search courses…" className="w-full sm:w-72" />
          </div>

          {isError ? (
            <ErrorState
              message={error instanceof Error ? error.message : 'We could not load courses.'}
              onRetry={() => void refetch()}
            />
          ) : (
            <>
              <DataTable
                columns={columns}
                data={data?.items ?? []}
                isLoading={isLoading}
                rowKey={(row) => row.id}
                caption="Admin course list"
                emptyTitle={search || status !== 'all' ? 'No matching courses' : 'No courses yet'}
                emptyDescription="Try a different filter, or create a new course to get started."
                emptyAction={
                  <Link to="/admin/courses/new" className={buttonClasses('primary', 'sm')}>
                    <Plus className="h-4 w-4" /> New course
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
        title={statusChange?.status === 'published' ? 'Unpublish course?' : 'Publish course?'}
        message={
          statusChange
            ? `"${statusChange.title}" will ${statusChange.status === 'published' ? 'no longer be visible in the public catalog' : 'become visible to students'}.`
            : ''
        }
        confirmLabel={statusChange?.status === 'published' ? 'Unpublish' : 'Publish'}
        tone="primary"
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
