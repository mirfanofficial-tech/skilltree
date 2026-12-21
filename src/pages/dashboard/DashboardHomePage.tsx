import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  BadgeDollarSign,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  TrendingUp,
  UserRound,
} from 'lucide-react';
import { Reveal } from '@/components/animation/Reveal';
import { SectionReveal } from '@/components/animation/SectionReveal';
import { Stagger, StaggerItem } from '@/components/animation/Stagger';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { CourseThumb } from '@/components/ui/CourseThumb';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { PageHeader, ProgressBar, StatCard } from '@/components/ui/Misc';
import { CardSkeleton, EmptyState, ErrorState, PageLoading } from '@/components/ui/States';
import { useAuth } from '@/hooks/useAuth';
import { useCourseThumbnails } from '@/hooks/useCourseThumbnails';
import { orderService } from '@/services/orderService';
import { userService } from '@/services/userService';
import type { Order } from '@/types';
import { formatCurrency, formatDate, percent } from '@/utils/format';
import { notify } from '@/utils/toast';

/** Student landing page: progress snapshot, courses, recent orders and shortcuts. */
export default function DashboardHomePage() {
  const thumbnails = useCourseThumbnails();
  const { user, refreshUser } = useAuth();
  const queryClient = useQueryClient();

  const enrollmentsQuery = useQuery({
    queryKey: ['enrollments'],
    queryFn: userService.enrollments,
  });
  const ordersQuery = useQuery({
    queryKey: ['orders', 'recent'],
    queryFn: () => orderService.list({ page: 1, pageSize: 5 }),
  });

  const enrollments = enrollmentsQuery.data ?? [];
  const orders = ordersQuery.data?.items ?? [];
  const averageProgress = enrollments.length
    ? Math.round(enrollments.reduce((sum, item) => sum + item.progressPercent, 0) / enrollments.length)
    : 0;
  const completedCount = enrollments.filter((item) => item.progressPercent >= 100).length;
  const isAffiliate = Boolean(user?.roles.includes('affiliate'));

  const becomeAffiliate = useMutation({
    mutationFn: userService.becomeAffiliate,
    onSuccess: async () => {
      await refreshUser();
      await queryClient.invalidateQueries({ queryKey: ['affiliate'] });
      notify.success('You are now an affiliate. Visit the affiliate area to get your share link.');
    },
    onError: (error: Error) => notify.error(error.message || 'Could not start your affiliate account.'),
  });

  if (enrollmentsQuery.isLoading && ordersQuery.isLoading) {
    return <PageLoading label="Loading your dashboard…" />;
  }

  const recentOrderColumns: Column<Order>[] = [
    {
      key: 'number',
      header: 'Order',
      cell: (order) => <span className="font-medium text-slate-900 dark:text-white">{order.number}</span>,
    },
    { key: 'package', header: 'Package', cell: (order) => order.packageName },
    {
      key: 'amount',
      header: 'Amount',
      cell: (order) => formatCurrency(order.amount, order.currency),
      hiddenOnMobile: true,
    },
    { key: 'status', header: 'Status', cell: (order) => <StatusBadge status={order.status} /> },
    {
      key: 'open',
      header: <span className="sr-only">Open</span>,
      cell: (order) => (
        <Link
          to={`/orders/${order.id}/status`}
          className="inline-flex rounded-lg p-1.5 text-brand-600 hover:bg-brand-50 dark:text-brand-300 dark:hover:bg-brand-950"
          aria-label={`View order ${order.number}`}
        >
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      ),
    },
  ];

  return (
    <div className="space-y-8">
      <Reveal>
        <PageHeader
          eyebrow="Student dashboard"
          title={`Welcome back, ${user?.name?.split(' ')[0] || 'there'}`}
          description="Pick up where you left off, track your progress and manage your orders in one place."
          actions={
            !isAffiliate ? (
              <Button
                variant="secondary"
                loading={becomeAffiliate.isPending}
                onClick={() => becomeAffiliate.mutate()}
              >
                <BadgeDollarSign className="h-4 w-4" aria-hidden="true" /> Become an affiliate
              </Button>
            ) : (
              <Link to="/affiliate">
                <Button variant="secondary">
                  <BadgeDollarSign className="h-4 w-4" aria-hidden="true" /> Affiliate area
                </Button>
              </Link>
            )
          }
        />
      </Reveal>

      <SectionReveal index={0} aria-label="Learning statistics">
        <Stagger className="grid gap-4 sm:grid-cols-3">
          <StaggerItem>
            <StatCard
              label="Courses enrolled"
              value={enrollmentsQuery.isLoading ? '—' : enrollments.length}
              countUpValue={enrollmentsQuery.isLoading ? undefined : enrollments.length}
              icon={<BookOpen className="h-5 w-5" aria-hidden="true" />}
              subtext="Courses in your library"
            />
          </StaggerItem>
          <StaggerItem>
            <StatCard
              label="Average progress"
              value={enrollmentsQuery.isLoading ? '—' : percent(averageProgress)}
              countUpValue={enrollmentsQuery.isLoading ? undefined : averageProgress}
              countUpFormat={(value) => percent(value)}
              icon={<TrendingUp className="h-5 w-5" aria-hidden="true" />}
              subtext="Across all enrolled courses"
              tone="sky"
            />
          </StaggerItem>
          <StaggerItem>
            <StatCard
              label="Completed courses"
              value={enrollmentsQuery.isLoading ? '—' : completedCount}
              countUpValue={enrollmentsQuery.isLoading ? undefined : completedCount}
              icon={<CheckCircle2 className="h-5 w-5" aria-hidden="true" />}
              subtext="100% of lessons finished"
              tone="emerald"
            />
          </StaggerItem>
        </Stagger>
      </SectionReveal>

      <Card>
        <CardHeader
          title="My courses"
          description="Continue learning right where you stopped."
          action={
            <Link to="/dashboard/courses">
              <Button variant="ghost" size="sm">
                View all <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
          }
        />
        <CardBody>
          {enrollmentsQuery.isError ? (
            <ErrorState
              message={enrollmentsQuery.error.message || 'We could not load your courses.'}
              onRetry={() => void enrollmentsQuery.refetch()}
            />
          ) : enrollmentsQuery.isLoading ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 3 }).map((_, index) => (
                <CardSkeleton key={index} />
              ))}
            </div>
          ) : enrollments.length === 0 ? (
            <EmptyState
              title="No courses yet"
              description="Purchase a package to unlock your courses and start learning."
              action={
                <Link to="/packages">
                  <Button>Browse packages</Button>
                </Link>
              }
            />
          ) : (
            <Stagger className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {enrollments.slice(0, 6).map((enrollment) => (
                <StaggerItem key={enrollment.id}>
                  <Link
                    to={`/dashboard/courses/${enrollment.courseId}`}
                    className="group block h-full overflow-hidden rounded-xl border border-slate-200 bg-white transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-card focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:border-slate-800 dark:bg-slate-900 motion-reduce:transform-none"
                  >
                    <CourseThumb title={enrollment.courseTitle} src={thumbnails.get(enrollment.courseId)} className="h-28 w-full transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transform-none" />
                    <div className="p-4">
                      <h4 className="line-clamp-2 text-sm font-semibold text-slate-900 transition-colors group-hover:text-brand-600 dark:text-white dark:group-hover:text-brand-300">
                        {enrollment.courseTitle}
                      </h4>
                      <div className="mt-4 flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span>Progress</span>
                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                          {percent(enrollment.progressPercent)}
                        </span>
                      </div>
                      <ProgressBar value={enrollment.progressPercent} className="mt-2" />
                      <p className="mt-4 flex items-center gap-1 text-xs font-semibold text-brand-600 dark:text-brand-300">
                        Continue learning <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </p>
                    </div>
                  </Link>
                </StaggerItem>
              ))}
            </Stagger>
          )}
        </CardBody>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Recent orders"
            description="Your latest purchases and payment status."
            action={
              <Link to="/dashboard/orders">
                <Button variant="ghost" size="sm">
                  All orders <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
            }
          />
          <CardBody>
            {ordersQuery.isError ? (
              <ErrorState
                message={ordersQuery.error.message || 'We could not load your recent orders.'}
                onRetry={() => void ordersQuery.refetch()}
              />
            ) : (
              <DataTable
                columns={recentOrderColumns}
                data={orders}
                rowKey={(order) => order.id}
                isLoading={ordersQuery.isLoading}
                caption="Recent orders"
                emptyTitle="No orders yet"
                emptyDescription="When you place an order it will appear here."
                emptyAction={
                  <Link to="/packages">
                    <Button size="sm">Explore packages</Button>
                  </Link>
                }
              />
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Quick links" description="Manage your account and earnings." />
          <CardBody className="space-y-3">
            <Link
              to="/dashboard/profile"
              className="flex items-center gap-3 rounded-xl border border-slate-200 p-4 transition hover:border-brand-300 hover:bg-brand-50/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:border-slate-800 dark:hover:border-brand-800 dark:hover:bg-brand-950/30"
            >
              <span className="rounded-lg bg-brand-50 p-2 text-brand-600 dark:bg-brand-950 dark:text-brand-300">
                <UserRound className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-slate-900 dark:text-white">Profile & password</span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">Update your personal details</span>
              </span>
              <ArrowRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
            </Link>
            <Link
              to="/affiliate"
              className="flex items-center gap-3 rounded-xl border border-slate-200 p-4 transition hover:border-brand-300 hover:bg-brand-50/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:border-slate-800 dark:hover:border-brand-800 dark:hover:bg-brand-950/30"
            >
              <span className="rounded-lg bg-emerald-50 p-2 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-300">
                <BadgeDollarSign className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-slate-900 dark:text-white">Affiliate area</span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">Referrals, earnings and payouts</span>
              </span>
              <Badge variant={isAffiliate ? 'success' : 'neutral'}>{isAffiliate ? 'Active' : 'Optional'}</Badge>
            </Link>
            <Link
              to="/dashboard/orders"
              className="flex items-center gap-3 rounded-xl border border-slate-200 p-4 transition hover:border-brand-300 hover:bg-brand-50/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:border-slate-800 dark:hover:border-brand-800 dark:hover:bg-brand-950/30"
            >
              <span className="rounded-lg bg-sky-50 p-2 text-sky-600 dark:bg-sky-950 dark:text-sky-300">
                <ClipboardList className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-slate-900 dark:text-white">Orders & invoices</span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">
                  {ordersQuery.isLoading ? 'Loading…' : `${ordersQuery.data?.total ?? 0} order(s) on record`}
                </span>
              </span>
              <ArrowRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
            </Link>
          </CardBody>
        </Card>
      </div>

      <p className="text-xs text-slate-400 dark:text-slate-500">
        Member since {formatDate(user?.createdAt)}
      </p>
    </div>
  );
}
