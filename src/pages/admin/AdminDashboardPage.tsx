import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Bar,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DollarSign, ShoppingBag, Truck, UserPlus, Users, Wallet } from 'lucide-react';
import type { AdminDashboard } from '@/types';
import { adminService } from '@/services/adminService';
import { SectionReveal } from '@/components/animation/SectionReveal';
import { Stagger, StaggerItem } from '@/components/animation/Stagger';
import { useCurrency } from '@/hooks/useCurrency';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { buttonClasses } from '@/components/ui/Button';
import { PageHeader, StatCard } from '@/components/ui/Misc';
import { EmptyState, ErrorState, PageLoading } from '@/components/ui/States';
import { StatusBadge } from '@/components/ui/Badge';
import { formatCurrency, formatDate } from '@/utils/format';

/** Stable, readable tooltip styling in both light and dark mode. */
const tooltipStyle = {
  backgroundColor: '#0f172a',
  border: '1px solid #334155',
  borderRadius: '8px',
  color: '#f8fafc',
  fontSize: '12px',
};

const statusColors = ['#f59e0b', '#0ea5e9', '#10b981', '#f43f5e', '#8b5cf6'];

export default function AdminDashboardPage() {
  const reduced = useReducedMotion();
  const currency = useCurrency();
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['admin', 'dashboard'],
    queryFn: () => adminService.dashboard(),
  });

  const packageColumns: Column<AdminDashboard['topPackages'][number]>[] = [
    {
      key: 'name',
      header: 'Package',
      cell: (row) => <span className="font-medium text-slate-900 dark:text-white">{row.name}</span>,
    },
    {
      key: 'orders',
      header: 'Orders',
      cell: (row) => row.orders,
      hiddenOnMobile: true,
    },
    {
      key: 'revenue',
      header: 'Revenue',
      cell: (row) => <span className="font-semibold">{formatCurrency(row.revenue, currency)}</span>,
    },
  ];

  const affiliateColumns: Column<AdminDashboard['topAffiliates'][number]>[] = [
    {
      key: 'name',
      header: 'Affiliate',
      cell: (row) => <span className="font-medium text-slate-900 dark:text-white">{row.name}</span>,
    },
    {
      key: 'purchases',
      header: 'Purchases',
      cell: (row) => row.purchases,
      hiddenOnMobile: true,
    },
    {
      key: 'earnings',
      header: 'Earnings',
      cell: (row) => <span className="font-semibold">{formatCurrency(row.earnings, currency)}</span>,
    },
  ];

  const orderColumns: Column<AdminDashboard['recentOrders'][number]>[] = [
    { key: 'number', header: 'Order', cell: (row) => <span className="font-mono text-xs">{row.number}</span> },
    { key: 'package', header: 'Package', cell: (row) => row.packageName },
    {
      key: 'amount',
      header: 'Amount',
      cell: (row) => formatCurrency(row.amount, row.currency),
      hiddenOnMobile: true,
    },
    { key: 'status', header: 'Status', cell: (row) => <StatusBadge status={row.status} /> },
    {
      key: 'date',
      header: 'Placed',
      cell: (row) => <span className="whitespace-nowrap text-xs">{formatDate(row.createdAt)}</span>,
      hiddenOnMobile: true,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administration"
        title="Dashboard overview"
        description="Revenue, orders and catalog performance across the platform."
        actions={
          <Link to="/admin/orders" className={buttonClasses('outline', 'sm')}>
            View all orders
          </Link>
        }
      />

      {isLoading ? (
        <PageLoading label="Loading admin dashboard" />
      ) : isError || !data ? (
        <ErrorState
          message={error instanceof Error ? error.message : 'We could not load the admin dashboard.'}
          onRetry={() => void refetch()}
        />
      ) : (
        <>
          <SectionReveal index={0} aria-label="Key metrics">
            <Stagger className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" stagger={0.04}>
              <StaggerItem y={12}>
                <StatCard
                  label="Package revenue"
                  value={formatCurrency(data.revenue, currency)}
                  subtext="Paid and approved orders"
                  tone="emerald"
                  icon={<DollarSign className="h-5 w-5" aria-hidden="true" />}
                />
              </StaggerItem>
              <StaggerItem y={12}>
                <StatCard
                  label="Product sales"
                  value={formatCurrency(data.productSales, currency)}
                  subtext="Confirmed, without delivery charges"
                  tone="emerald"
                  icon={<Wallet className="h-5 w-5" aria-hidden="true" />}
                />
              </StaggerItem>
              <StaggerItem y={12}>
                <StatCard
                  label="Product orders to check"
                  value={data.pendingProductOrders}
                  subtext="Waiting for payment check"
                  tone="amber"
                  icon={<Truck className="h-5 w-5" aria-hidden="true" />}
                />
              </StaggerItem>
              <StaggerItem y={12}>
                <StatCard
                  label="Package orders"
                  value={data.orders}
                  subtext="All orders placed"
                  tone="brand"
                  icon={<ShoppingBag className="h-5 w-5" aria-hidden="true" />}
                />
              </StaggerItem>
              <StaggerItem y={12}>
                <StatCard
                  label="New users"
                  value={data.newUsers}
                  subtext="Registered in the last 30 days"
                  tone="sky"
                  icon={<UserPlus className="h-5 w-5" aria-hidden="true" />}
                />
              </StaggerItem>
              <StaggerItem y={12}>
                <StatCard
                  label="Active affiliates"
                  value={data.activeAffiliates}
                  subtext="Approved affiliate partners"
                  tone="amber"
                  icon={<Users className="h-5 w-5" aria-hidden="true" />}
                />
              </StaggerItem>
            </Stagger>
          </SectionReveal>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader title="Revenue & orders" description="Monthly revenue with order volume" />
              <CardBody>
                {data.revenueSeries.length === 0 ? (
                  <EmptyState title="No sales yet" description="Revenue and order trends will appear here once orders are placed." />
                ) : (
                  <div className="h-72 w-full text-slate-500 dark:text-slate-400">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={data.revenueSeries} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                        <CartesianGrid stroke="currentColor" strokeOpacity={0.2} vertical={false} />
                        <XAxis dataKey="month" tick={{ fill: 'currentColor', fontSize: 12 }} tickLine={false} axisLine={false} />
                        <YAxis
                          yAxisId="revenue"
                          tick={{ fill: 'currentColor', fontSize: 12 }}
                          tickLine={false}
                          axisLine={false}
                          width={52}
                        />
                        <YAxis
                          yAxisId="orders"
                          orientation="right"
                          allowDecimals={false}
                          tick={{ fill: 'currentColor', fontSize: 12 }}
                          tickLine={false}
                          axisLine={false}
                          width={32}
                        />
                        <Tooltip contentStyle={tooltipStyle} itemStyle={{ color: '#e2e8f0' }} labelStyle={{ color: '#ffffff' }} />
                        <Legend wrapperStyle={{ fontSize: 12 }} />
                        <Bar
                          yAxisId="revenue"
                          dataKey="revenue"
                          name="Revenue"
                          fill="#4f46e5"
                          radius={[4, 4, 0, 0]}
                          isAnimationActive={!reduced}
                        />
                        <Line
                          yAxisId="orders"
                          type="monotone"
                          dataKey="orders"
                          name="Orders"
                          stroke="#0ea5e9"
                          strokeWidth={2}
                          dot={{ r: 3 }}
                          isAnimationActive={!reduced}
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="Orders by status" description="Where current orders stand" />
              <CardBody>
                {data.ordersByStatus.every((item) => item.count === 0) ? (
                  <EmptyState title="No orders yet" description="A status breakdown will appear once the first order is placed." />
                ) : (
                  <div className="h-72 w-full text-slate-500 dark:text-slate-400">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={data.ordersByStatus.filter((item) => item.count > 0)}
                          dataKey="count"
                          nameKey="status"
                          cx="50%"
                          cy="50%"
                          outerRadius={92}
                          label
                          isAnimationActive={!reduced}
                        >
                          {data.ordersByStatus.filter((item) => item.count > 0).map((entry, index) => (
                            <Cell key={entry.status} fill={statusColors[index % statusColors.length]} />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={tooltipStyle} itemStyle={{ color: '#e2e8f0' }} labelStyle={{ color: '#ffffff' }} />
                        <Legend wrapperStyle={{ fontSize: 12 }} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardBody>
            </Card>
          </div>

          <div className="grid gap-6 xl:grid-cols-2">
            <Card>
              <CardHeader title="Top packages" description="Best sellers by revenue" />
              <CardBody>
                <DataTable
                  columns={packageColumns}
                  data={data.topPackages}
                  rowKey={(row) => row.id}
                  dense
                  caption="Top packages by revenue"
                  emptyTitle="No package sales yet"
                  emptyDescription="This table fills up once packages are purchased."
                  emptyAction={
                    <Link to="/admin/packages" className={buttonClasses('outline', 'sm')}>
                      Manage packages
                    </Link>
                  }
                />
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="Top affiliates" description="Partners driving the most purchases" />
              <CardBody>
                <DataTable
                  columns={affiliateColumns}
                  data={data.topAffiliates}
                  rowKey={(row) => row.id}
                  dense
                  caption="Top affiliates by earnings"
                  emptyTitle="No affiliate activity yet"
                  emptyDescription="Referral purchases will appear here."
                  emptyAction={
                    <Link to="/admin/affiliates" className={buttonClasses('outline', 'sm')}>
                      Manage affiliates
                    </Link>
                  }
                />
              </CardBody>
            </Card>
          </div>

          <Card>
            <CardHeader
              title="Recent orders"
              description="Latest purchases across all customers"
              action={
                <Link to="/admin/orders" className={buttonClasses('outline', 'sm')}>
                  All orders
                </Link>
              }
            />
            <CardBody>
              <DataTable
                columns={orderColumns}
                data={data.recentOrders}
                rowKey={(row) => row.id}
                dense
                caption="Recently placed orders"
                emptyTitle="No recent orders"
                emptyDescription="Orders will show up here as soon as customers check out."
              />
            </CardBody>
          </Card>
        </>
      )}
    </div>
  );
}
