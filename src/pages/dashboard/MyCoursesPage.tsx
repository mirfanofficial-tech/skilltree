import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, BookOpen } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { CourseThumb } from '@/components/ui/CourseThumb';
import { PageHeader, ProgressBar, SearchInput } from '@/components/ui/Misc';
import { CardSkeleton, EmptyState, ErrorState } from '@/components/ui/States';
import { Tabs, type TabItem } from '@/components/ui/Tabs';
import { useCourseThumbnails } from '@/hooks/useCourseThumbnails';
import { useDebounce } from '@/hooks/useDebounce';
import { userService } from '@/services/userService';
import type { Enrollment } from '@/types';
import { formatDate, percent, titleCase } from '@/utils/format';

type CourseFilter = 'all' | 'in-progress' | 'completed' | 'not-started';

const filters: TabItem<CourseFilter>[] = [
  { id: 'all', label: 'All' },
  { id: 'in-progress', label: 'In progress' },
  { id: 'completed', label: 'Completed' },
  { id: 'not-started', label: 'Not started' },
];

function matchesFilter(enrollment: Enrollment, filter: CourseFilter): boolean {
  if (filter === 'completed') return enrollment.progressPercent >= 100;
  if (filter === 'not-started') return enrollment.progressPercent === 0;
  if (filter === 'in-progress') return enrollment.progressPercent > 0 && enrollment.progressPercent < 100;
  return true;
}

/** Complete enrollment list with client-side search and progress filtering. */
export default function MyCoursesPage() {
  const thumbnails = useCourseThumbnails();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<CourseFilter>('all');
  const debouncedSearch = useDebounce(search, 250);

  const enrollmentsQuery = useQuery({
    queryKey: ['enrollments'],
    queryFn: userService.enrollments,
  });

  const enrollments = enrollmentsQuery.data ?? [];
  const visible = enrollments.filter(
    (item) =>
      matchesFilter(item, filter) &&
      (!debouncedSearch.trim() ||
        item.courseTitle.toLowerCase().includes(debouncedSearch.trim().toLowerCase())),
  );
  const hasCriteria = Boolean(debouncedSearch.trim()) || filter !== 'all';

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Learning"
        title="My courses"
        description="Every course you have access to, with your current progress at a glance."
        actions={
          <Link to="/packages">
            <Button variant="outline" size="sm">
              Browse packages
            </Button>
          </Link>
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search my courses…"
          className="w-full sm:max-w-sm"
        />
        <Tabs tabs={filters} value={filter} onChange={setFilter} className="w-full sm:w-auto" />
      </div>

      {enrollmentsQuery.isError ? (
        <ErrorState
          message={enrollmentsQuery.error.message || 'We could not load your enrollment list.'}
          onRetry={() => void enrollmentsQuery.refetch()}
        />
      ) : enrollmentsQuery.isLoading ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
          {Array.from({ length: 6 }).map((_, index) => (
            <CardSkeleton key={index} />
          ))}
        </div>
      ) : enrollments.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-6 w-6" aria-hidden="true" />}
          title="Your course library is empty"
          description="Courses appear here after you purchase a package."
          action={
            <Link to="/packages">
              <Button>Explore packages</Button>
            </Link>
          }
        />
      ) : visible.length === 0 ? (
        <EmptyState
          title="No courses match your filters"
          description="Try another search term or choose a different progress filter."
          action={
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSearch('');
                setFilter('all');
              }}
            >
              Clear filters
            </Button>
          }
        />
      ) : (
        <>
          <p className="text-xs text-slate-500 dark:text-slate-400" aria-live="polite">
            Showing {visible.length} of {enrollments.length} course{enrollments.length === 1 ? '' : 's'}
            {hasCriteria ? ' (filtered)' : ''}
          </p>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {visible.map((enrollment) => (
              <Link
                key={enrollment.id}
                to={`/dashboard/courses/${enrollment.courseId}`}
                className="group rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                aria-label={`Open ${enrollment.courseTitle}`}
              >
                <Card className="h-full overflow-hidden transition group-hover:-translate-y-0.5 group-hover:shadow-card">
                  <CourseThumb title={enrollment.courseTitle} src={thumbnails.get(enrollment.courseId)} className="h-32 w-full" />
                  <div className="space-y-4 p-5">
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="line-clamp-2 text-base font-semibold text-slate-900 group-hover:text-brand-600 dark:text-white dark:group-hover:text-brand-300">
                        {enrollment.courseTitle}
                      </h3>
                      <Badge
                        variant={
                          enrollment.progressPercent >= 100
                            ? 'success'
                            : enrollment.progressPercent > 0
                              ? 'brand'
                              : 'neutral'
                        }
                      >
                        {enrollment.progressPercent >= 100
                          ? 'Completed'
                          : enrollment.progressPercent > 0
                            ? 'In progress'
                            : 'Not started'}
                      </Badge>
                    </div>
                    <div>
                      <div className="mb-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                        <span>Progress</span>
                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                          {percent(enrollment.progressPercent)}
                        </span>
                      </div>
                      <ProgressBar value={enrollment.progressPercent} />
                    </div>
                    <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      <span>Enrolled {formatDate(enrollment.enrolledAt)}</span>
                      <span className="flex items-center gap-1 font-semibold text-brand-600 dark:text-brand-300">
                        {titleCase(enrollment.progressPercent >= 100 ? 'review course' : 'continue')}
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    </div>
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
