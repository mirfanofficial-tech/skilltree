import { Link, useParams } from 'react-router-dom';
import { Seo } from '@/components/Seo';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Check, CircleDollarSign, Clock, Layers, ShoppingBag } from 'lucide-react';
import { PulseBadge } from '@/components/animation/PulseBadge';
import { Reveal } from '@/components/animation/Reveal';
import { Stagger, StaggerItem } from '@/components/animation/Stagger';
import { buttonClasses } from '@/components/ui/Button';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Card, CardBody } from '@/components/ui/Card';
import { CourseThumb } from '@/components/ui/CourseThumb';
import { InfoNote } from '@/components/ui/Misc';
import { CardSkeleton, EmptyState, ErrorState, Skeleton } from '@/components/ui/States';
import { useAuth } from '@/hooks/useAuth';
import { catalogService } from '@/services/catalogService';
import { errorMessage } from '@/services/errors';
import { formatCurrency, formatDuration, titleCase } from '@/utils/format';
import { plainText } from '@/utils/richText';
import { RichText } from '@/components/ui/RichText';

export default function PackageDetailPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const { user } = useAuth();
  const packageQuery = useQuery({
    queryKey: ['package', slug],
    queryFn: () => catalogService.packageBySlug(slug),
    enabled: Boolean(slug),
  });

  const pkg = packageQuery.data;
  const isMissing =
    packageQuery.isError && (packageQuery.error as { status?: number } | null)?.status === 404;

  const notFoundState = (
    <EmptyState
      title="Package not found"
      description="This package may have been removed or the link may be incorrect. Browse the current catalog to find something similar."
      action={
        <Link to="/packages" className={buttonClasses('primary', 'md')}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to packages
        </Link>
      }
    />
  );

  const cover = pkg?.thumbnail || pkg?.courses.find((item) => item.thumbnail)?.thumbnail;
  return (
    <div className="container-page py-10 sm:py-16">
      {pkg ? (
        <Seo
          title={`${pkg.name} | SkillsTree`}
          description={plainText(pkg.description)}
          path={`/packages/${pkg.slug}`}
          image={cover || undefined}
          type="product"
          jsonLd={{
            '@context': 'https://schema.org',
            '@type': 'Product',
            name: pkg.name,
            description: plainText(pkg.description),
            ...(cover ? { image: cover } : {}),
            offers: {
              '@type': 'Offer',
              price: pkg.price.toFixed(2),
              priceCurrency: pkg.currency,
              availability: 'https://schema.org/InStock',
              url: `https://skillstree.online/packages/${pkg.slug}`,
            },
          }}
        />
      ) : (
        !packageQuery.isLoading && <Seo title="Package not found | SkillsTree" noindex />
      )}
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-sm text-ink-500 dark:text-ink-400">
        <Link to="/" className="hover:text-brand-600 dark:hover:text-brand-400">Home</Link>
        <span aria-hidden="true">/</span>
        <Link to="/packages" className="hover:text-brand-600 dark:hover:text-brand-400">Packages</Link>
        {pkg && (
          <>
            <span aria-hidden="true">/</span>
            <span className="font-medium text-ink-700 dark:text-ink-200" aria-current="page">{pkg.name}</span>
          </>
        )}
      </nav>

      {packageQuery.isLoading && (
        <div className="mt-8 space-y-6" aria-busy="true" aria-live="polite">
          <Skeleton className="h-9 w-72 max-w-full" />
          <Skeleton className="h-4 w-full max-w-2xl" />
          <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
            <div className="rounded-2xl border border-ink-200/70 bg-white p-5 dark:border-ink-800 dark:bg-ink-900">
              <Skeleton className="h-52 w-full rounded-xl" />
              <Skeleton className="mt-5 h-6 w-1/2" />
              <Skeleton className="mt-3 h-4 w-full" />
              <Skeleton className="mt-2 h-4 w-3/4" />
            </div>
            <CardSkeleton />
          </div>
        </div>
      )}

      {packageQuery.isError && (
        <div className="mt-8">
          {isMissing ? (
            notFoundState
          ) : (
            <ErrorState message={errorMessage(packageQuery.error)} onRetry={() => void packageQuery.refetch()} />
          )}
        </div>
      )}

      {!packageQuery.isLoading && !packageQuery.isError && !pkg && <div className="mt-8">{notFoundState}</div>}

      {pkg && (
        <Reveal className="mt-8 grid gap-8 lg:grid-cols-[1.5fr_1fr]">
          {/* ---------- Package content ---------- */}
          <div className="space-y-6">
            <Card className="overflow-hidden">
              <div className="relative">
                <CourseThumb title={pkg.name} src={pkg.thumbnail || pkg.courses.find((item) => item.thumbnail)?.thumbnail} priority className="h-48 w-full rounded-t-2xl sm:h-56" />
                <div className="absolute left-4 top-4 flex flex-wrap gap-2">
                  <StatusBadge status={pkg.status} />
                  {pkg.featured && <PulseBadge><Badge variant="brand">Featured</Badge></PulseBadge>}
                </div>
              </div>
              <CardBody className="p-6 sm:p-8">
                <h1 className="text-2xl font-bold tracking-tight text-ink-950 dark:text-white sm:text-3xl">{pkg.name}</h1>
                <RichText html={pkg.description} className="mt-3 text-ink-600 dark:text-ink-300" />

                <dl className="mt-6 grid grid-cols-2 gap-4 rounded-xl bg-ink-50 p-4 dark:bg-ink-950/50 sm:grid-cols-3">
                  <div>
                    <dt className="text-xs font-medium uppercase tracking-wide text-ink-500 dark:text-ink-400">Courses</dt>
                    <dd className="mt-1 flex items-center gap-1.5 text-lg font-semibold text-ink-950 dark:text-white">
                      <Layers className="h-4 w-4 text-brand-500" aria-hidden="true" /> {pkg.courses.length}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium uppercase tracking-wide text-ink-500 dark:text-ink-400">Lessons</dt>
                    <dd className="mt-1 flex items-center gap-1.5 text-lg font-semibold text-ink-950 dark:text-white">
                      <Clock className="h-4 w-4 text-brand-500" aria-hidden="true" />
                      {pkg.courses.reduce((sum, course) => sum + course.lessons.length, 0)}
                    </dd>
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <dt className="text-xs font-medium uppercase tracking-wide text-ink-500 dark:text-ink-400">Commission</dt>
                    <dd className="mt-1 flex items-center gap-1.5 text-lg font-semibold text-brand-600 dark:text-brand-400">
                      <CircleDollarSign className="h-4 w-4" aria-hidden="true" /> {pkg.commissionPercent}%
                    </dd>
                  </div>
                </dl>
              </CardBody>
            </Card>

            <Card>
              <CardBody className="p-6 sm:p-8">
                <h2 className="text-lg font-bold text-ink-950 dark:text-white">What you will learn</h2>
                <p className="mt-1 text-sm text-ink-500 dark:text-ink-400">
                  These courses are included in this package.
                </p>
                {pkg.courses.length === 0 ? (
                  <div className="mt-5">
                    <EmptyState
                      title="Course list is being updated"
                      description="Check back soon, or contact us if you need details about this package."
                      action={<Link to="/contact" className={buttonClasses('outline', 'sm')}>Ask us about it</Link>}
                    />
                  </div>
                ) : (
                  <Stagger as="ul" className="mt-5 divide-y divide-ink-200/60 dark:divide-ink-800">
                    {pkg.courses.map((course) => {
                      const totalSeconds = course.lessons.reduce((sum, lesson) => sum + lesson.durationSeconds, 0);
                      return (
                        <StaggerItem as="li" key={course.id} className="flex flex-col gap-4 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center">
                          <Link to={`/courses/${course.slug}`} className="shrink-0" aria-label={`View ${course.title}`}>
                            <CourseThumb title={course.title} src={course.thumbnail} className="h-20 w-full rounded-xl sm:w-32" />
                          </Link>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap gap-2">
                              <Badge variant="brand">{course.category}</Badge>
                              <Badge>{titleCase(course.level)}</Badge>
                            </div>
                            <h3 className="mt-2 font-semibold text-ink-950 dark:text-white">
                              <Link to={`/courses/${course.slug}`} className="transition hover:text-brand-600 dark:hover:text-brand-400">
                                {course.title}
                              </Link>
                            </h3>
                            <p className="mt-1 line-clamp-2 text-sm text-ink-500 dark:text-ink-400">{plainText(course.description)}</p>
                          </div>
                          <div className="flex shrink-0 items-center gap-4 text-xs text-ink-500 dark:text-ink-400 sm:flex-col sm:items-end sm:gap-1">
                            <span>{course.lessons.length} lessons</span>
                            <span>{formatDuration(totalSeconds)}</span>
                          </div>
                        </StaggerItem>
                      );
                    })}
                  </Stagger>
                )}
              </CardBody>
            </Card>
          </div>

          {/* ---------- Purchase sidebar ---------- */}
          <div>
            <Card className="group lg:sticky lg:top-24 transition-[box-shadow,transform] duration-200 hover:-translate-y-1 hover:shadow-xl motion-reduce:transform-none">
              <CardBody className="p-6">
                <p className="text-sm text-ink-500 dark:text-ink-400">One-time package price</p>
                <p className="mt-1 text-4xl font-bold tracking-tight text-ink-950 transition-colors group-hover:text-brand-600 dark:text-white dark:group-hover:text-brand-300">
                  {formatCurrency(pkg.price, pkg.currency)}
                </p>
                <ul className="mt-6 space-y-3 text-sm text-ink-700 dark:text-ink-200">
                  <li className="flex items-center gap-2"><Check className="h-4 w-4 text-emerald-500" aria-hidden="true" /> {pkg.courses.length} courses included</li>
                  <li className="flex items-center gap-2"><Check className="h-4 w-4 text-emerald-500" aria-hidden="true" /> Learn at your own pace</li>
                  <li className="flex items-center gap-2"><Check className="h-4 w-4 text-emerald-500" aria-hidden="true" /> Access from your student dashboard</li>
                </ul>
                <Link
                  to={`/checkout/${pkg.slug}`}
                  className={buttonClasses('primary', 'lg', 'mt-7 w-full')}
                  aria-label={`Enroll in ${pkg.name}`}
                >
                  <ShoppingBag className="h-4 w-4" aria-hidden="true" /> Enroll now
                </Link>
                <Link to="/#faq" className={buttonClasses('ghost', 'sm', 'mt-2 w-full')}>
                  Read the FAQ <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                {user?.roles.includes('affiliate') && user.hasPackage && (
                  <div className="mt-6">
                    <InfoNote tone="info">
                      Share this package with your referral link to earn a <strong>{pkg.commissionPercent}% one-level commission</strong> on
                      actual purchases — never for recruiting people.
                    </InfoNote>
                  </div>
                )}
              </CardBody>
            </Card>
          </div>
        </Reveal>
      )}
    </div>
  );
}
