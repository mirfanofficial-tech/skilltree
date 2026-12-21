/** What an affiliate can sell, and how their product sales and earnings are doing. */
import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { BadgeDollarSign, Download, Eye, MousePointerClick, Percent, Share2, ShoppingBag } from 'lucide-react';
import { OrderTimeline } from '@/components/shop/OrderTimeline';
import { ProductPhoto } from '@/components/shop/ProductPhoto';
import { ShareProductModal } from '@/components/shop/ShareProductModal';
import { Badge, type BadgeVariant } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { InfoNote, PageHeader, StatCard } from '@/components/ui/Misc';
import { Modal } from '@/components/ui/Modal';
import { EmptyState, ErrorState, PageLoading } from '@/components/ui/States';
import { Tabs } from '@/components/ui/Tabs';
import { useCurrency } from '@/hooks/useCurrency';
import { affiliateService } from '@/services/affiliateService';
import { errorMessage } from '@/services/errors';
import type { AffiliateProduct, AffiliateSale } from '@/types';
import { downloadCsv } from '@/utils/csv';
import { formatCurrency, formatDate } from '@/utils/format';
import { ORDER_STATUS, orderSummary } from '@/utils/shopOrder';

const PERIODS = [
  { id: '7', label: 'Last 7 days' },
  { id: '30', label: 'Last 30 days' },
  { id: '0', label: 'All time' },
] as const;
type Period = (typeof PERIODS)[number]['id'];

const COMMISSION: Record<AffiliateSale['commissionStatus'], { label: string; badge: BadgeVariant }> = {
  waiting: { label: 'Waiting for payment check', badge: 'neutral' },
  none: { label: 'No commission', badge: 'neutral' },
  pending: { label: 'Pending', badge: 'warning' },
  approved: { label: 'Approved', badge: 'success' },
  paid: { label: 'Paid', badge: 'success' },
  reversed: { label: 'Reversed', badge: 'danger' },
};

/** When a pending commission becomes withdrawable. */
const nextStep = (sale: AffiliateSale) => {
  if (sale.commissionStatus !== 'pending') return '';
  return sale.approvesAfter
    ? `Can be approved after ${formatDate(sale.approvesAfter)}`
    : 'The waiting period starts at delivery';
};

export default function AffiliateProductsPage() {
  const currency = useCurrency();
  const [period, setPeriod] = useState<Period>('30');
  const [view, setView] = useState<'products' | 'sales'>('products');
  const [sharing, setSharing] = useState<AffiliateProduct | null>(null);
  const [viewing, setViewing] = useState<AffiliateSale | null>(null);
  const query = useQuery({
    queryKey: ['affiliate', 'shop', period],
    queryFn: () => affiliateService.shop(Number(period)),
    placeholderData: keepPreviousData,
  });
  const money = (value: number) => formatCurrency(value, currency);
  const data = query.data;

  const exportSales = () => {
    downloadCsv(
      'product-sales.csv',
      ['Date', 'Order', 'Product', 'Quantity', 'Sale amount', 'Customer', 'City', 'Order status', 'Commission', 'Commission status', 'Reason'],
      (data?.sales ?? []).map((sale) => [
        formatDate(sale.createdAt),
        sale.number,
        sale.items.map((line) => `${line.name} x ${line.quantity}`).join('; '),
        sale.quantity,
        sale.amount,
        sale.customerName,
        sale.city,
        ORDER_STATUS[sale.status].label,
        sale.commission,
        COMMISSION[sale.commissionStatus].label,
        sale.reason,
      ]),
    );
  };

  const columns: Column<AffiliateSale>[] = [
    {
      key: 'order',
      header: 'Order',
      cell: (sale) => (
        <span>
          <span className="block font-mono text-xs font-semibold">{sale.number}</span>
          <span className="block text-xs text-slate-500">{formatDate(sale.createdAt)}</span>
        </span>
      ),
    },
    { key: 'product', header: 'Product', cell: (sale) => orderSummary(sale) },
    {
      key: 'customer',
      header: 'Customer',
      hiddenOnMobile: true,
      cell: (sale) => `${sale.customerName}, ${sale.city}`,
    },
    {
      key: 'status',
      header: 'Order status',
      cell: (sale) => <Badge variant={ORDER_STATUS[sale.status].badge}>{ORDER_STATUS[sale.status].label}</Badge>,
    },
    {
      key: 'commission',
      header: 'Commission',
      cell: (sale) => (
        <span>
          <span className="block font-semibold">{money(sale.commission)}</span>
          <Badge variant={COMMISSION[sale.commissionStatus].badge}>{COMMISSION[sale.commissionStatus].label}</Badge>
        </span>
      ),
    },
    {
      key: 'view',
      header: '',
      cell: (sale) => (
        <Button variant="outline" size="sm" onClick={() => setViewing(sale)} aria-label={`View order ${sale.number}`}>
          <Eye className="h-3.5 w-3.5" /> View
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Affiliate program"
        title="Sell Products"
        description="Share a product link. You earn when the customer's payment is confirmed."
      />

      {query.isLoading ? (
        <PageLoading label="Loading products…" />
      ) : query.isError || !data ? (
        <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
      ) : (
        <>
          <Tabs tabs={[...PERIODS]} value={period} onChange={setPeriod} />
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Link clicks"
              value={String(data.summary.clicks)}
              subtext="All your referral links"
              icon={<MousePointerClick className="h-5 w-5" />}
            />
            <StatCard label="Orders" value={String(data.summary.orders)} icon={<ShoppingBag className="h-5 w-5" />} tone="emerald" />
            <StatCard
              label="Conversion rate"
              value={`${data.summary.conversionRate}%`}
              subtext="Orders for each click"
              icon={<Percent className="h-5 w-5" />}
              tone="amber"
            />
            <StatCard
              label="Pending commission"
              value={money(data.summary.pending)}
              subtext={`Approved ${money(data.summary.approved)} · Paid ${money(data.summary.paid)}`}
              icon={<BadgeDollarSign className="h-5 w-5" />}
              tone="emerald"
            />
          </div>

          <Tabs
            value={view}
            onChange={setView}
            tabs={[
              { id: 'products', label: 'Products to sell', count: data.products.length },
              { id: 'sales', label: 'My product sales', count: data.sales.length },
            ]}
          />

          {view === 'products' ? (
            data.products.length === 0 ? (
              <EmptyState title="No products yet" description="Products will appear here once they are added." />
            ) : (
              <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {data.products.map((product) => (
                  <li key={product.id}>
                    <Card className="h-full overflow-hidden">
                      <ProductPhoto url={product.images[0]?.url} alt={product.name} className="aspect-[4/3] w-full" />
                      <CardBody className="space-y-3 p-4">
                        <div>
                          <h2 className="font-semibold text-slate-900 dark:text-white">{product.name}</h2>
                          <p className="text-sm text-slate-500">
                            {money(product.price)} · {product.stock ? `${product.stock} in stock` : 'Out of stock'}
                          </p>
                        </div>
                        <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
                          You earn <strong>{money(product.commissionPerUnit)}</strong> per unit
                          <span className="block text-xs opacity-80">{product.commissionLabel}</span>
                        </p>
                        <dl className="grid grid-cols-3 gap-2 text-center text-xs">
                          {[
                            ['Clicks', product.clicks],
                            ['Orders', product.orders],
                            ['Earned', money(product.earned)],
                          ].map(([label, value]) => (
                            <div key={label} className="rounded-lg bg-slate-100 py-1.5 dark:bg-slate-800">
                              <dt className="text-slate-500">{label}</dt>
                              <dd className="font-semibold">{value}</dd>
                            </div>
                          ))}
                        </dl>
                        <Button fullWidth size="sm" onClick={() => setSharing(product)} aria-label={`Share ${product.name}`}>
                          <Share2 className="h-4 w-4" /> Share
                        </Button>
                      </CardBody>
                    </Card>
                  </li>
                ))}
              </ul>
            )
          ) : (
            <Card>
              <CardBody className="space-y-4">
                <div className="flex justify-end">
                  <Button variant="outline" size="sm" onClick={exportSales} disabled={!data.sales.length}>
                    <Download className="h-4 w-4" /> Export to spreadsheet
                  </Button>
                </div>
                <DataTable
                  columns={columns}
                  data={data.sales}
                  rowKey={(sale) => sale.id}
                  caption="Your product sales"
                  emptyTitle="No sales in this period"
                  emptyDescription="Orders placed through your product links appear here."
                />
              </CardBody>
            </Card>
          )}
        </>
      )}

      <ShareProductModal product={sharing} code={data?.code ?? ''} currency={currency} onClose={() => setSharing(null)} />

      <Modal open={Boolean(viewing)} onClose={() => setViewing(null)} title={viewing ? `Order ${viewing.number}` : ''}>
        {viewing && (
          <div className="space-y-4">
            <p className="text-sm">
              {orderSummary(viewing)} for {viewing.customerName}, {viewing.city}
            </p>
            <p className="text-sm">
              Your commission: <strong>{money(viewing.commission)}</strong>{' '}
              <Badge variant={COMMISSION[viewing.commissionStatus].badge}>{COMMISSION[viewing.commissionStatus].label}</Badge>
            </p>
            {nextStep(viewing) && <p className="text-xs text-slate-500">{nextStep(viewing)}.</p>}
            {viewing.reason && <InfoNote tone="warning">{viewing.reason}</InfoNote>}
            <OrderTimeline order={viewing} />
          </div>
        )}
      </Modal>
    </div>
  );
}
