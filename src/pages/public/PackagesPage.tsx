import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Check, Info } from 'lucide-react';
import { PulseBadge } from '@/components/animation/PulseBadge';
import { Reveal } from '@/components/animation/Reveal';
import { SectionReveal } from '@/components/animation/SectionReveal';
import { Stagger, StaggerItem } from '@/components/animation/Stagger';
import { buttonClasses } from '@/components/ui/Button';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Card, CardBody } from '@/components/ui/Card';
import { CourseThumb } from '@/components/ui/CourseThumb';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { PageHeader, SearchInput } from '@/components/ui/Misc';
import { CardSkeleton, EmptyState, ErrorState } from '@/components/ui/States';
import { useDebounce } from '@/hooks/useDebounce';
import { catalogService } from '@/services/catalogService';
import { errorMessage } from '@/services/errors';
import { formatCurrency } from '@/utils/format';

interface ComparisonRow {
  feature: string;
  /** Values keyed by package id so each row can render per-package cells. */
  values: Record<string, ReactNode>;
}

export default function PackagesPage() {
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);

  const packagesQuery = useQuery({
    queryKey: ['packages', 'public', 'all'],
    queryFn: () => catalogService.packages({ activeOnly: true, pageSize: 100 }),
  });

  const term = debouncedSearch.trim().toLowerCase();
  const packages = (packagesQuery.data?.items ?? []).filter(
    (pkg) =>
      !term ||
      pkg.name.toLowerCase().includes(term) ||
      pkg.description.toLowerCase().includes(term) ||
      pkg.courses.some((course) => course.title.toLowerCase().includes(term)),
  );

  const comparisonColumns: Column<ComparisonRow>[] = [
    {
      key: 'feature',
      header: 'Feature',
      cell: (row) => <span className="font-medium text-ink-950 dark:text-white">{row.feature}</span>,
    },
    ...packages.map(
      (pkg): Column<ComparisonRow> => ({
        key: pkg.id,
        header: (
          <Link to={`/packages/${pkg.slug}`} className="text-brand-700 hover:underline dark:text-brand-300">
            {pkg.name}
          </Link>
        ),
        cell: (row) => row.values[pkg.id],
      }),
    ),
  ];

  const comparisonRows: ComparisonRow[] = [
    {
      feature: 'Price',
      values: Object.fromEntries(
        packages.map((pkg) => [pkg.id, <span key={pkg.id} className="font-semibold">{formatCurrency(pkg.price, pkg.currency)}</span>]),
      ),
    },
    {
      feature: 'Number of courses',
      values: Object.fromEntries(packages.map((pkg) => [pkg.id, `${pkg.courses.length} courses`])),
    },
    {
      feature: 'Commission %',
      values: Object.fromEntries(
        packages.map((pkg) => [
          pkg.id,
          <span key={pkg.id}>
            <span className="font-semibold text-brand-600 dark:text-brand-400">{pkg.commissionPercent}%</span>
            <span className="block text-xs text-ink-500 dark:text-ink-400">one-level only</span>
          </span>,
        ]),
      ),
    },
    {
      feature: 'Team commission %',
      values: Object.fromEntries(
        packages.map((pkg) => [
          pkg.id,
          pkg.teamCommissionPercent > 0 ? (
            <span key={pkg.id} className="font-semibold text-brand-600 dark:text-brand-400">
              {pkg.teamCommissionPercent}%
            </span>
          ) : (
            <span key={pkg.id} className="text-ink-500 dark:text-ink-400">Not included</span>
          ),
        ]),
      ),
    },
    {
      feature: 'Network marketing',
      values: Object.fromEntries(
        packages.map((pkg) => [
          pkg.id,
          pkg.networkMarketing ? (
            <Badge key={pkg.id} variant="success">Enabled</Badge>
          ) : (
            <span key={pkg.id} className="text-ink-500 dark:text-ink-400">Not included</span>
          ),
        ]),
      ),
    },
    {
      feature: 'Status',
      values: Object.fromEntries(packages.map((pkg) => [pkg.id, <StatusBadge key={pkg.id} status={pkg.status} />])),
    },
    {
      feature: 'Featured',
      values: Object.fromEntries(
        packages.map((pkg) => [
          pkg.id,
          pkg.featured ? <Badge key={pkg.id} variant="brand">Featured</Badge> : <span key={pkg.id} className="text-ink-500 dark:text-ink-400">Standard</span>,
        ]),
      ),
    },
  ];

  return (
    <div className="container-page py-12 sm:py-16">
      <Reveal>
        <PageHeader
          eyebrow="Catalog"
          title="Choose your package"
          description="Compare prices, included courses and commission rates. All packages here are active and ready to purchase."
          actions={
            <Link to="/#faq" className={buttonClasses('outline', 'md')}>
              Questions? Read the FAQ
            </Link>
          }
        />
      </Reveal>

      <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search packages or courses…"
          className="w-full sm:max-w-sm"
        />
        <p className="text-sm text-ink-500 dark:text-ink-400" aria-live="polite">
          {packagesQuery.isLoading ? 'Loading packages…' : `${packages.length} package${packages.length === 1 ? '' : 's'} available`}
        </p>
      </div>

      {/* ---------- Package grid ---------- */}
      <SectionReveal index={0} className="mt-6" aria-label="Available packages" aria-busy={packagesQuery.isLoading}>
        {packagesQuery.isError ? (
          <ErrorState message={errorMessage(packagesQuery.error)} onRetry={() => void packagesQuery.refetch()} />
        ) : (
          <>
            {packagesQuery.isLoading && (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 6 }).map((_, index) => <CardSkeleton key={index} />)}
              </div>
            )}
            {!packagesQuery.isLoading && packages.length === 0 && (
              <EmptyState
                title={term ? 'No matching packages' : 'No packages available yet'}
                description={
                  term
                    ? 'Try a different package or course name.'
                    : 'Our catalog is being prepared. Check back shortly for new bundles.'
                }
                action={
                  term ? (
                    <button type="button" className={buttonClasses('secondary', 'sm')} onClick={() => setSearch('')}>
                      Clear search
                    </button>
                  ) : (
                    <Link to="/contact" className={buttonClasses('primary', 'sm')}>Contact us</Link>
                  )
                }
              />
            )}
            {!packagesQuery.isLoading && packages.length > 0 && (
              <Stagger className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {packages.map((pkg) => {
                  const visibleCourses = pkg.courses.slice(0, 5);
                  const remaining = pkg.courses.length - visibleCourses.length;
                  return (
                    <StaggerItem key={pkg.id} className="h-full">
                      <Card
                        interactive
                        className="group flex h-full flex-col overflow-hidden"
                        data-cursor="view"
                      >
                        <div className="relative">
                          <CourseThumb
                            title={pkg.name}
                            src={pkg.thumbnail || pkg.courses.find((item) => item.thumbnail)?.thumbnail}
                            className="h-32 w-full rounded-t-xl bg-gradient-to-br from-brand-50 to-canvas-soft transition-transform duration-300 ease-out motion-reduce:transform-none group-hover:scale-[1.04]"
                          />
                          <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                            {pkg.featured && (
                              <PulseBadge><Badge variant="brand">Featured</Badge></PulseBadge>
                            )}
                            <Badge variant="success">{pkg.courses.length} courses</Badge>
                          </div>
                        </div>
                        <CardBody className="flex flex-1 flex-col p-6">
                          <h2 className="text-lg font-semibold text-ink-950 transition-colors group-hover:text-brand-600 dark:text-ink-50 dark:group-hover:text-brand-300">
                            {pkg.name}
                          </h2>
                          <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-ink-500 dark:text-ink-300">
                            {pkg.description}
                          </p>

                          <div className="mt-4">
                            <p className="text-xs font-semibold uppercase tracking-wide text-ink-400 dark:text-ink-500">
                              Included courses
                            </p>
                            <ul className="mt-2 space-y-1.5 transition-transform duration-300 group-hover:translate-x-1 motion-reduce:transform-none">
                              {visibleCourses.map((course) => (
                                <li key={course.id} className="flex items-start gap-2 text-sm text-ink-600 dark:text-ink-400">
                                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" aria-hidden="true" />
                                  <Link to={`/courses/${course.slug}`} className="transition-colors hover:text-brand-600 dark:hover:text-brand-400">
                                    {course.title}
                                  </Link>
                                </li>
                              ))}
                              {remaining > 0 && (
                                <li className="text-sm text-brand-500 dark:text-brand-400">+ {remaining} more on the details page</li>
                              )}
                              {pkg.courses.length === 0 && (
                                <li className="text-sm text-ink-400 dark:text-ink-500">Course list is being updated.</li>
                              )}
                            </ul>
                          </div>

                          <div className="mt-5 grid grid-cols-3 gap-3 border-t border-ink-100 pt-4 dark:border-ink-800">
                            <div>
                              <p className="text-xs text-ink-400 dark:text-ink-500">Price</p>
                              <p className="text-lg font-bold text-ink-900 transition-colors group-hover:text-brand-600 dark:text-white dark:group-hover:text-brand-300">
                                {formatCurrency(pkg.price, pkg.currency)}
                              </p>
                            </div>
                            <div>
                              <p className="text-xs text-ink-400 dark:text-ink-500">Commission</p>
                              <p className="text-lg font-bold text-brand-600 dark:text-brand-400">{pkg.commissionPercent}%</p>
                            </div>
                            <div>
                              <p className="text-xs text-ink-400 dark:text-ink-500">Team</p>
                              <p className="text-lg font-bold text-brand-600 dark:text-brand-400">
                                {pkg.teamCommissionPercent > 0 ? `${pkg.teamCommissionPercent}%` : '—'}
                              </p>
                            </div>
                          </div>
                          {pkg.networkMarketing && (
                            <p className="mt-3 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                              Included in network marketing
                            </p>
                          )}

                          <Link
                            to={`/packages/${pkg.slug}`}
                            className={buttonClasses('primary', 'md', 'mt-5 w-full transition-[transform,box-shadow] group-hover:shadow-lg group-hover:shadow-brand-500/25')}
                            aria-label={`View details for ${pkg.name}`}
                          >
                            View details <ArrowRight className="h-4 w-4" aria-hidden="true" />
                          </Link>
                        </CardBody>
                      </Card>
                    </StaggerItem>
                  );
                })}
              </Stagger>
            )}
          </>
        )}
      </SectionReveal>

      {/* ---------- Comparison table ---------- */}
      <SectionReveal index={1} className="mt-14" aria-labelledby="compare-heading">
        <Reveal className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 id="compare-heading" className="section-title">
              Compare packages
            </h2>
            <p className="section-lead mt-2">
              A side-by-side view of price, course count, commission and availability.
            </p>
          </div>
          <p className="flex items-center gap-2 text-xs text-ink-500 dark:text-ink-400">
            <Info className="h-4 w-4" aria-hidden="true" /> Commission is one-level and paid on sales only.
          </p>
        </Reveal>
        <div className="mt-5">
          {packagesQuery.isError ? (
            <ErrorState message={errorMessage(packagesQuery.error)} onRetry={() => void packagesQuery.refetch()} />
          ) : (
            <DataTable
              columns={comparisonColumns}
              data={packages.length ? comparisonRows : []}
              rowKey={(row) => row.feature}
              isLoading={packagesQuery.isLoading}
              caption="Active package comparison"
              emptyTitle={term ? 'No packages to compare' : 'Nothing to compare yet'}
              emptyDescription={term ? 'Clear your search to see the full comparison.' : 'Active packages will appear here once published.'}
              emptyAction={
                term ? (
                  <button type="button" className={buttonClasses('secondary', 'sm')} onClick={() => setSearch('')}>
                    Clear search
                  </button>
                ) : undefined
              }
              dense
            />
          )}
        </div>
      </SectionReveal>
    </div>
  );
}
