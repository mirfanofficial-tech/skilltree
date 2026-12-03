import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  BadgeCheck,
  CircleDollarSign,
  Clock3,
  Info,
  MousePointerClick,
  ShoppingBag,
  TriangleAlert,
  Users,
  Wallet,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { affiliateService } from '@/services/affiliateService';
import { errorMessage } from '@/services/errors';
import { Reveal } from '@/components/animation/Reveal';
import { SectionReveal } from '@/components/animation/SectionReveal';
import { Stagger, StaggerItem } from '@/components/animation/Stagger';
import { useCurrency } from '@/hooks/useCurrency';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { Input } from '@/components/ui/FormField';
import { CopyButton, PageHeader, StatCard, InfoNote, ProgressBar } from '@/components/ui/Misc';
import { StatusBadge } from '@/components/ui/Badge';
import { EmptyState, ErrorState, PageLoading } from '@/components/ui/States';
import type { Referral } from '@/types';
import { formatCurrency, formatDate } from '@/utils/format';

/** Affiliate overview: referral link, performance stats, earnings trend and recent sales. */
export default function AffiliateDashboardPage() {
  const reduced = useReducedMotion();
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['affiliate', 'dashboard'],
    queryFn: affiliateService.dashboard,
  });

  const profile = data?.profile;
  const stats = data?.stats;
  const currency = useCurrency();
  const shareLink = profile ? `${window.location.origin}/?ref=${profile.code}` : '';

  const columns: Column<Referral>[] = [
    {
      key: 'date',
      header: 'Date',
      cell: (row) => <span className="whitespace-nowrap">{formatDate(row.date)}</span>,
    },
    { key: 'package', header: 'Package', cell: (row) => row.packageName },
    {
      key: 'amount',
      header: 'Order amount',
      cell: (row) => formatCurrency(row.orderAmount, row.currency),
      hiddenOnMobile: true,
    },
    {
      key: 'commission',
      header: 'Commission',
      cell: (row) => (
        <span className="font-semibold text-emerald-600 dark:text-emerald-400">
          {formatCurrency(row.commission, row.currency)}
        </span>
      ),
    },
    { key: 'status', header: 'Status', cell: (row) => <StatusBadge status={row.status} /> },
    {
      key: 'order',
      header: 'Order ID',
      cell: (row) => <span className="font-mono text-xs text-slate-500 dark:text-slate-400">{row.orderId}</span>,
      hiddenOnMobile: true,
    },
  ];

  return (
    <div className="space-y-6">
      <Reveal>
        <PageHeader
          eyebrow="Affiliate program"
          title="Affiliate dashboard"
          description="Track the traffic you send, the packages your referrals buy and the commissions you earn."
          actions={
            <>
              <Link to="/affiliate/referrals">
                <Button variant="outline" size="sm">
                  <Users className="h-4 w-4" /> My Affiliates
                </Button>
              </Link>
              <Link to="/affiliate/payouts">
                <Button size="sm">
                  <Wallet className="h-4 w-4" /> Withdrawals
                </Button>
              </Link>
            </>
          }
        />
      </Reveal>

      {/* Commission model is stated prominently on every affiliate view. */}
      <InfoNote tone="info">
        <p className="flex items-start gap-2 font-medium">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          Commission is earned only on actual package sales to your referrals. No recruitment rewards.
        </p>
      </InfoNote>

      {isLoading ? (
        <PageLoading label="Loading affiliate dashboard…" />
      ) : isError ? (
        <ErrorState
          message={errorMessage(error)}
          onRetry={() => {
            void refetch();
          }}
        />
      ) : !profile || !stats ? (
        <EmptyState
          title="You are not an affiliate yet"
          description="Join the affiliate program from your profile page to get a referral link and start earning on package sales."
          action={
            <Link to="/dashboard/profile">
              <Button size="sm">Go to profile</Button>
            </Link>
          }
        />
      ) : (
        <>
          {profile.status !== 'approved' && (
            <InfoNote tone="warning">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-2">
                  <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <div>
                    <p className="font-semibold">
                      {profile.status === 'pending'
                        ? 'Your affiliate application is pending review'
                        : 'Your affiliate account is suspended'}
                    </p>
                    <p className="mt-0.5">
                      {profile.status === 'pending'
                        ? 'You can share your link now, but commissions are only credited after an administrator approves your account.'
                        : 'Commissions are paused and payout requests are unavailable until an administrator reinstates your account.'}
                    </p>
                  </div>
                </div>
                <StatusBadge status={profile.status} />
              </div>
            </InfoNote>
          )}

          <SectionReveal index={0} aria-labelledby="affiliate-rank-heading">
            <Card>
              <CardHeader
                title="Your rank"
                description="Ranks are based on the total value of paid orders you refer — not recruitment."
                action={
                  <span className="flex items-center gap-2 rounded-full bg-brand-50 px-3 py-1 text-sm font-semibold text-brand-700 dark:bg-brand-950 dark:text-brand-200">
                    <Award className="h-4 w-4" aria-hidden="true" />
                    {profile.rank?.name ?? 'Unranked'}
                  </span>
                }
              />
              <CardBody className="space-y-4">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                      {formatCurrency(profile.totalSales, currency)}
                    </p>
                    <p className="text-sm text-slate-500 dark:text-slate-400">Personal sales volume</p>
                  </div>
                  <div className="text-right text-sm text-slate-500 dark:text-slate-400">
                    {profile.nextRank ? (
                      <p>
                        Next rank <span className="font-semibold text-slate-700 dark:text-slate-200">{profile.nextRank.name}</span> at{' '}
                        {formatCurrency(profile.nextRank.minSales, currency)}
                      </p>
                    ) : (
                      <p className="font-semibold text-emerald-600 dark:text-emerald-400">Top rank reached</p>
                    )}
                  </div>
                </div>
                <ProgressBar value={profile.rankProgress} showLabel />
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {profile.nextRank
                    ? `Earn ${formatCurrency(profile.amountToNextRank, currency)} more in personal sales to reach ${profile.nextRank.name}.`
                    : 'You have reached the highest rank currently available.'}
                </p>
              </CardBody>
            </Card>
          </SectionReveal>

          <SectionReveal index={0} aria-labelledby="affiliate-stats-heading" className="space-y-3">
            <h2 id="affiliate-stats-heading" className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              Performance at a glance
            </h2>
            <Stagger className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <StaggerItem>
                <StatCard
                  label="Link clicks"
                  value={stats.clicks.toLocaleString()}
                  countUpValue={stats.clicks}
                  countUpFormat={(value) => Math.round(value).toLocaleString()}
                  icon={<MousePointerClick className="h-5 w-5" />}
                  subtext="Visits using your referral link"
                  tone="sky"
                />
              </StaggerItem>
              <StaggerItem>
                <StatCard
                  label="Purchases"
                  value={stats.purchases.toLocaleString()}
                  countUpValue={stats.purchases}
                  countUpFormat={(value) => Math.round(value).toLocaleString()}
                  icon={<ShoppingBag className="h-5 w-5" />}
                  subtext="Packages bought through your link"
                  tone="brand"
                />
              </StaggerItem>
              <StaggerItem>
                <StatCard
                  label="Conversion rate"
                  value={`${stats.conversionRate.toFixed(1)}%`}
                  countUpValue={stats.conversionRate}
                  countUpFormat={(value) => `${value.toFixed(1)}%`}
                  icon={<BadgeCheck className="h-5 w-5" />}
                  subtext="Purchases divided by clicks"
                  tone="emerald"
                />
              </StaggerItem>
              <StaggerItem>
                <StatCard
                  label="Pending earnings"
                  value={formatCurrency(stats.pending, currency)}
                  countUpValue={stats.pending}
                  countUpFormat={(value) => formatCurrency(value, currency)}
                  icon={<Clock3 className="h-5 w-5" />}
                  subtext="Awaiting order confirmation"
                  tone="amber"
                />
              </StaggerItem>
              <StaggerItem>
                <StatCard
                  label="Approved earnings"
                  value={formatCurrency(stats.approved, currency)}
                  countUpValue={stats.approved}
                  countUpFormat={(value) => formatCurrency(value, currency)}
                  icon={<Wallet className="h-5 w-5" />}
                  subtext="Available to request as a payout"
                  tone="emerald"
                />
              </StaggerItem>
              <StaggerItem>
                <StatCard
                  label="Paid earnings"
                  value={formatCurrency(stats.paid, currency)}
                  countUpValue={stats.paid}
                  countUpFormat={(value) => formatCurrency(value, currency)}
                  icon={<CircleDollarSign className="h-5 w-5" />}
                  subtext={`Lifetime total ${formatCurrency(stats.total, currency)}`}
                />
              </StaggerItem>
            </Stagger>
          </SectionReveal>

          <div className="grid gap-6 lg:grid-cols-5">
            <Card className="lg:col-span-2">
              <CardHeader
                title="Your referral link"
                description="Share it with people who might enjoy the courses."
                action={<StatusBadge status={profile.status} />}
              />
              <CardBody className="space-y-5">
                <div>
                  <label htmlFor="affiliate-share-link" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                    Shareable link
                  </label>
                  <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
                    <Input
                      id="affiliate-share-link"
                      value={shareLink}
                      readOnly
                      onFocus={(event) => event.target.select()}
                      aria-label="Shareable referral link"
                      className="min-w-0 flex-1 font-mono text-xs"
                    />
                    <CopyButton value={shareLink} label="Copy link" />
                  </div>
                  <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                    The referral cookie stays active for 30 days after a click.
                  </p>
                </div>
                <div>
                  <label htmlFor="affiliate-code" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                    Your code
                  </label>
                  <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
                    <Input
                      id="affiliate-code"
                      value={profile.code}
                      readOnly
                      onFocus={(event) => event.target.select()}
                      aria-label="Affiliate code"
                      className="min-w-0 flex-1 font-mono text-sm font-semibold tracking-wide"
                    />
                    <CopyButton value={profile.code} label="Copy code" />
                  </div>
                </div>
              </CardBody>
            </Card>

            <Reveal className="lg:col-span-3">
              <Card>
              <CardHeader title="Earnings by month" description="Commission earned on completed referral purchases." />
              <CardBody>
                {data.monthly.length === 0 ? (
                  <EmptyState
                    title="No earnings data yet"
                    description="Once someone buys a package through your link, your monthly earnings will appear here."
                  />
                ) : (
                  <div
                    className="h-72 w-full text-slate-500 dark:text-slate-400"
                    role="img"
                    aria-label="Bar chart of affiliate earnings by month"
                  >
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data.monthly} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                        <CartesianGrid stroke="currentColor" strokeDasharray="3 3" strokeOpacity={0.2} vertical={false} />
                        <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fill: 'currentColor', fontSize: 12 }} />
                        <YAxis
                          width={90}
                          tickLine={false}
                          axisLine={false}
                          tick={{ fill: 'currentColor', fontSize: 11 }}
                          tickFormatter={(value: number) => formatCurrency(value, currency)}
                        />
                        <Tooltip
                          cursor={{ fill: 'rgba(99, 102, 241, 0.08)' }}
                          content={({ active, payload, label }) =>
                            active && payload?.length ? (
                              <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-900">
                                <p className="font-semibold text-slate-800 dark:text-white">{String(label)}</p>
                                <p className="mt-1 text-brand-600 dark:text-brand-300">
                                  {formatCurrency(Number(payload[0]?.value ?? 0), currency)} earned
                                </p>
                              </div>
                            ) : null
                          }
                        />
                        <Bar
                          dataKey="earnings"
                          name="Earnings"
                          fill="#6366f1"
                          radius={[6, 6, 0, 0]}
                          maxBarSize={48}
                          isAnimationActive={!reduced}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardBody>
              </Card>
            </Reveal>
          </div>

          <Card>
            <CardHeader
              title="Recent referrals"
              description="The five most recent purchases made through your link."
              action={
                <Link to="/affiliate/referrals">
                  <Button variant="ghost" size="sm">
                    View all <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
              }
            />
            <CardBody>
              <DataTable
                columns={columns}
                data={data.recentReferrals}
                rowKey={(row) => row.id}
                isLoading={isLoading}
                caption="Recent referral purchases"
                emptyTitle="No referrals yet"
                emptyDescription="Share your referral link to see purchases here."
              />
            </CardBody>
          </Card>
        </>
      )}
    </div>
  );
}
