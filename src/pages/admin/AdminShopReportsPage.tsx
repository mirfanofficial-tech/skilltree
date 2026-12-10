/** What the shop sold, what came back, who sold it and what is still owed. */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Download, HandCoins, ShoppingBag, TrendingUp, Undo2 } from 'lucide-react';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { PageHeader, StatCard } from '@/components/ui/Misc';
import { ErrorState, PageLoading } from '@/components/ui/States';
import { Tabs } from '@/components/ui/Tabs';
import { errorMessage } from '@/services/errors';
import { shopOrderService } from '@/services/shopOrderService';
import type { ShopReport, ShopReportGroup } from '@/types';
import { downloadCsv } from '@/utils/csv';
import { formatCurrency } from '@/utils/format';

const PERIODS = [
  { id: '7', label: 'Last 7 days' },
  { id: '30', label: 'Last 30 days' },
  { id: '90', label: 'Last 90 days' },
  { id: '0', label: 'All time' },
] as const;

type Seller = ShopReport['affiliates'][number];
type Owed = ShopReport['owed'][number];

export default function AdminShopReportsPage() {
  const [period, setPeriod] = useState<(typeof PERIODS)[number]['id']>('30');
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['admin', 'shop-reports', period],
    queryFn: () => shopOrderService.report(Number(period)),
  });

  const money = (value: number) => formatCurrency(value, data?.currency);
  const person = (row: Seller | Owed) => (
    <span>
      <span className="block font-medium text-slate-900 dark:text-white">{row.name}</span>
      <span className="block font-mono text-xs text-slate-500">{row.code}</span>
    </span>
  );

  const figures = <T extends ShopReportGroup>(): Column<T>[] => [
    { key: 'orders', header: 'Orders', cell: (row) => row.orders },
    { key: 'units', header: 'Units sold', cell: (row) => row.units, hiddenOnMobile: true },
    { key: 'sales', header: 'Sales', cell: (row) => <span className="font-semibold">{money(row.sales)}</span> },
    { key: 'commission', header: 'Commission', cell: (row) => money(row.commission), hiddenOnMobile: true },
    {
      key: 'returns',
      header: 'Returns',
      cell: (row) => (row.returned ? `${row.returned} (${row.returnRate}%)` : '0'),
    },
  ];

  const exportGroups = (file: string, title: string, rows: ShopReportGroup[]) =>
    downloadCsv(
      file,
      [title, 'Orders', 'Units sold', 'Sales', 'Commission', 'Shipped', 'Returned', 'Return rate %'],
      rows.map((row) => [row.name, row.orders, row.units, row.sales, row.commission, row.shipped, row.returned, row.returnRate]),
    );

  const exportButton = (label: string, disabled: boolean, onClick: () => void) => (
    <Button variant="outline" size="sm" disabled={disabled} onClick={onClick} aria-label={label}>
      <Download className="h-3.5 w-3.5" /> Export
    </Button>
  );

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Administration" title="Shop reports" description="Product sales, returns, best sellers and commission still to pay." />
      <Tabs tabs={[...PERIODS]} value={period} onChange={setPeriod} />

      {isLoading ? (
        <PageLoading label="Loading shop reports" />
      ) : isError || !data ? (
        <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Product sales"
              value={money(data.summary.sales)}
              subtext={`Plus ${money(data.summary.delivery)} delivery charges`}
              tone="emerald"
              icon={<TrendingUp className="h-5 w-5" />}
            />
            <StatCard
              label="Orders placed"
              value={String(data.summary.orders)}
              subtext={`${data.summary.statuses.pending ?? 0} to check · ${data.summary.statuses.rejected ?? 0} rejected · ${data.summary.statuses.cancelled ?? 0} cancelled`}
              icon={<ShoppingBag className="h-5 w-5" />}
            />
            <StatCard
              label="Return rate"
              value={`${data.summary.returnRate}%`}
              subtext={`${data.summary.returned} of ${data.summary.shipped} shipped parcels`}
              tone="amber"
              icon={<Undo2 className="h-5 w-5" />}
            />
            <StatCard
              label="Commission on these orders"
              value={money(data.summary.commission)}
              subtext="Reversed commission left out"
              tone="sky"
              icon={<HandCoins className="h-5 w-5" />}
            />
          </div>

          <Card>
            <CardHeader
              title="Best products"
              description="Sales are confirmed orders that were not cancelled or returned."
              action={exportButton('Export products', !data.products.length, () => exportGroups('shop-products.csv', 'Product', data.products))}
            />
            <CardBody>
              <DataTable
                columns={[
                  { key: 'name', header: 'Product', cell: (row: ShopReportGroup) => <span className="font-medium">{row.name}</span> },
                  ...figures<ShopReportGroup>(),
                ]}
                data={data.products}
                rowKey={(row) => row.id}
                dense
                caption="Products by sales"
                emptyTitle="No orders in this period"
              />
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Best affiliates"
              description="A high return rate is worth a closer look."
              action={exportButton('Export affiliates', !data.affiliates.length, () => exportGroups('shop-affiliates.csv', 'Affiliate', data.affiliates))}
            />
            <CardBody>
              <DataTable
                columns={[{ key: 'name', header: 'Affiliate', cell: person }, ...figures<Seller>()]}
                data={data.affiliates}
                rowKey={(row) => row.id}
                dense
                caption="Affiliates by product sales"
                emptyTitle="No affiliate sales in this period"
              />
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Product commission owed"
              description="The balance today, whatever period is chosen. Approved amounts can be withdrawn."
              action={
                <div className="flex gap-2">
                  {exportButton('Export commission owed', !data.owed.length, () =>
                    downloadCsv(
                      'shop-commission-owed.csv',
                      ['Affiliate', 'Code', 'Approved, unpaid', 'Pending'],
                      data.owed.map((row) => [row.name, row.code, row.approved, row.pending]),
                    ),
                  )}
                  <Link to="/admin/payouts" className={buttonClasses('outline', 'sm')}>
                    Payouts
                  </Link>
                </div>
              }
            />
            <CardBody>
              <DataTable
                columns={[
                  { key: 'name', header: 'Affiliate', cell: person },
                  { key: 'approved', header: 'Approved, unpaid', cell: (row: Owed) => <span className="font-semibold">{money(row.approved)}</span> },
                  { key: 'pending', header: 'Pending', cell: (row: Owed) => money(row.pending) },
                ]}
                data={data.owed}
                rowKey={(row) => row.id}
                dense
                caption="Product commission owed by affiliate"
                emptyTitle="Nothing is owed"
              />
            </CardBody>
          </Card>
        </>
      )}
    </div>
  );
}
