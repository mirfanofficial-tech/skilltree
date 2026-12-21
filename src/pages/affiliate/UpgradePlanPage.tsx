import { useQuery } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router-dom';
import { Check } from 'lucide-react';
import { catalogService } from '@/services/catalogService';
import { orderService } from '@/services/orderService';
import { errorMessage } from '@/services/errors';
import { Button } from '@/components/ui/Button';
import { Card, CardBody } from '@/components/ui/Card';
import { InfoNote, PageHeader } from '@/components/ui/Misc';
import { EmptyState, ErrorState, PageLoading } from '@/components/ui/States';
import { formatCurrency } from '@/utils/format';

/** The packages a member owns, plus those priced above the most valuable one. */
export default function UpgradePlanPage() {
  const needPackage = Boolean((useLocation().state as { needPackage?: boolean } | null)?.needPackage);
  const packages = useQuery({
    queryKey: ['packages', 'upgrade'],
    queryFn: () => catalogService.packages({ pageSize: 100 }),
  });
  const orders = useQuery({
    queryKey: ['orders', 'upgrade'],
    queryFn: () => orderService.list({ pageSize: 100 }),
  });

  const all = [...(packages.data?.items ?? [])].sort((a, b) => a.price - b.price);
  const owned = new Set(
    (orders.data?.items ?? [])
      .filter((order) => order.status === 'paid' || order.status === 'approved')
      .map((order) => order.packageId),
  );
  const highest = Math.max(0, ...all.filter((pkg) => owned.has(pkg.id)).map((pkg) => pkg.price));
  const options = all.filter((pkg) => owned.has(pkg.id) || pkg.price > highest);
  const failed = packages.error ?? orders.error;

  return (
    <div className="space-y-6">
      <PageHeader title="Upgrade Plan" description="Your current packages and the ones you can move up to." />
      {needPackage && (
        <InfoNote tone="warning">Building your network is unlocked once you buy a package. Until then you can sell products.</InfoNote>
      )}
      <InfoNote tone="info">An upgrade is a new purchase at the full package price.</InfoNote>
      {packages.isLoading || orders.isLoading ? (
        <PageLoading />
      ) : failed ? (
        <ErrorState
          message={errorMessage(failed)}
          onRetry={() => {
            void packages.refetch();
            void orders.refetch();
          }}
        />
      ) : options.length === 0 ? (
        <EmptyState title="No packages available" />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {options.map((pkg) => (
            <Card key={pkg.id}>
              <CardBody className="flex h-full flex-col gap-4">
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{pkg.name}</h2>
                <p className="text-2xl font-bold text-slate-900 dark:text-white">
                  {formatCurrency(pkg.price, pkg.currency)}
                </p>
                <p className="flex-1 text-sm text-slate-500 dark:text-slate-400">
                  {pkg.courses.length} courses · {pkg.commissionPercent}% commission on referred sales
                </p>
                {owned.has(pkg.id) ? (
                  <p className="flex items-center gap-2 text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                    <Check className="h-4 w-4" aria-hidden="true" /> You own this package
                  </p>
                ) : (
                  <Link to={`/checkout/${pkg.slug}`} className="inline-block">
                    <Button size="sm">Upgrade</Button>
                  </Link>
                )}
              </CardBody>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
