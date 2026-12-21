import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Seo } from '@/components/Seo';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, BookOpen, Clock, GraduationCap, Lock, PlayCircle, ShieldCheck } from 'lucide-react';
import { Reveal } from '@/components/animation/Reveal';
import { ScrollProgress } from '@/components/animation/ScrollProgress';
import { Stagger, StaggerItem } from '@/components/animation/Stagger';
import { buttonClasses } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Card, CardBody } from '@/components/ui/Card';
import { CourseThumb } from '@/components/ui/CourseThumb';
import { VideoPlayer } from '@/components/VideoPlayer';
import { InfoNote } from '@/components/ui/Misc';
import { CardSkeleton, EmptyState, ErrorState, Skeleton } from '@/components/ui/States';
import { catalogService } from '@/services/catalogService';
import { errorMessage } from '@/services/errors';
import type { Lesson } from '@/types';
import { formatDuration, titleCase } from '@/utils/format';
import { getEmbedUrl, isPlayableVideo } from '@/utils/video';
import { plainText } from '@/utils/richText';
import { RichText } from '@/components/ui/RichText';

/** Inline player for free preview lessons only; full access requires enrollment. */
function PreviewPlayer({ lesson }: { lesson: Lesson }) {
  if (getEmbedUrl(lesson.videoUrl) || isPlayableVideo(lesson.videoUrl)) {
    return (
      <VideoPlayer
        url={lesson.videoUrl}
        title={`Free preview: ${lesson.title}`}
        className="rounded-xl border border-ink-200/70 dark:border-ink-800"
      />
    );
  }
  return (
    <InfoNote tone="warning">
      This preview video is not available right now. Please contact us if the lesson should be playable.
    </InfoNote>
  );
}

export default function CourseDetailPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const [activePreview, setActivePreview] = useState<string | null>(null);

  const courseQuery = useQuery({
    queryKey: ['course', slug],
    queryFn: () => catalogService.courseBySlug(slug),
    enabled: Boolean(slug),
  });
  // Packages are fetched so we can point learners at a bundle that includes this course.
  const packagesQuery = useQuery({
    queryKey: ['packages', 'public', 'course-links'],
    queryFn: () => catalogService.packages({ activeOnly: true, pageSize: 100 }),
  });

  const course = courseQuery.data;
  const parentPackage = (packagesQuery.data?.items ?? []).find(
    (pkg) => pkg.courseIds.includes(course?.id ?? '') || pkg.courses.some((item) => item.id === course?.id),
  );
  const packagePath = parentPackage ? `/packages/${parentPackage.slug}` : '/packages';
  const isMissing = courseQuery.isError && (courseQuery.error as { status?: number } | null)?.status === 404;

  const totalSeconds = course?.lessons.reduce((sum, lesson) => sum + lesson.durationSeconds, 0) ?? 0;
  const sortedLessons = course ? [...course.lessons].sort((a, b) => a.sortOrder - b.sortOrder) : [];

  const notFoundState = (
    <EmptyState
      title="Course not found"
      description="This course may have been unpublished or the link may be incorrect. Explore the current catalog instead."
      action={
        <Link to="/packages" className={buttonClasses('primary', 'md')}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to packages
        </Link>
      }
    />
  );

  return (
    <div className="container-page py-10 sm:py-16">
      {course ? (
        <Seo
          title={`${course.title} | SkillsTree`}
          description={plainText(course.description)}
          path={`/courses/${course.slug}`}
          image={course.thumbnail || undefined}
          jsonLd={{
            '@context': 'https://schema.org',
            '@type': 'Course',
            name: course.title,
            description: plainText(course.description),
            provider: { '@type': 'Organization', name: 'SkillsTree', sameAs: 'https://skillstree.online' },
            ...(course.thumbnail ? { image: course.thumbnail } : {}),
          }}
        />
      ) : (
        !courseQuery.isLoading && <Seo title="Course not found | SkillsTree" noindex />
      )}
      <ScrollProgress />
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-sm text-ink-500 dark:text-ink-400">
        <Link to="/" className="hover:text-brand-600 dark:hover:text-brand-400">Home</Link>
        <span aria-hidden="true">/</span>
        <Link to="/packages" className="hover:text-brand-600 dark:hover:text-brand-400">Packages</Link>
        {course && (
          <>
            <span aria-hidden="true">/</span>
            <span className="font-medium text-ink-700 dark:text-ink-200" aria-current="page">{course.title}</span>
          </>
        )}
      </nav>

      {courseQuery.isLoading && (
        <div className="mt-8 space-y-6" aria-busy="true" aria-live="polite">
          <Skeleton className="h-9 w-80 max-w-full" />
          <Skeleton className="h-4 w-full max-w-2xl" />
          <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
            <div className="rounded-2xl border border-ink-200/70 bg-white p-5 dark:border-ink-800 dark:bg-ink-900">
              <Skeleton className="h-48 w-full rounded-xl" />
              <Skeleton className="mt-5 h-6 w-1/2" />
              <Skeleton className="mt-3 h-4 w-full" />
            </div>
            <CardSkeleton />
          </div>
        </div>
      )}

      {courseQuery.isError && (
        <div className="mt-8">
          {isMissing ? (
            notFoundState
          ) : (
            <ErrorState message={errorMessage(courseQuery.error)} onRetry={() => void courseQuery.refetch()} />
          )}
        </div>
      )}

      {!courseQuery.isLoading && !courseQuery.isError && !course && <div className="mt-8">{notFoundState}</div>}

      {course && (
        <Reveal className="mt-8 grid gap-8 lg:grid-cols-[1.5fr_1fr]">
          {/* ---------- Course content ---------- */}
          <div className="space-y-6">
            <Card className="overflow-hidden">
              <CourseThumb title={course.title} src={course.thumbnail} priority className="h-44 w-full rounded-t-2xl sm:h-56" />
              <CardBody className="p-6 sm:p-8">
                <div className="flex flex-wrap gap-2">
                  <Badge variant="brand">{course.category}</Badge>
                  <Badge>{titleCase(course.level)}</Badge>
                </div>
                <h1 className="mt-4 text-2xl font-bold tracking-tight text-ink-950 dark:text-white sm:text-3xl">
                  {course.title}
                </h1>
                <RichText html={course.description} className="mt-3 text-ink-600 dark:text-ink-300" />
                <dl className="mt-6 flex flex-wrap gap-x-8 gap-y-3 text-sm">
                  <div className="flex items-center gap-2 text-ink-600 dark:text-ink-300">
                    <GraduationCap className="h-4 w-4 text-brand-500" aria-hidden="true" />
                    <dt className="sr-only">Instructor</dt>
                    <dd>{course.instructor}</dd>
                  </div>
                  <div className="flex items-center gap-2 text-ink-600 dark:text-ink-300">
                    <BookOpen className="h-4 w-4 text-brand-500" aria-hidden="true" />
                    <dt className="sr-only">Lessons</dt>
                    <dd>{course.lessons.length} lessons</dd>
                  </div>
                  <div className="flex items-center gap-2 text-ink-600 dark:text-ink-300">
                    <Clock className="h-4 w-4 text-brand-500" aria-hidden="true" />
                    <dt className="sr-only">Total duration</dt>
                    <dd>{formatDuration(totalSeconds)}</dd>
                  </div>
                </dl>
              </CardBody>
            </Card>

            <Card>
              <CardBody className="p-6 sm:p-8">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-ink-950 dark:text-white">Lessons</h2>
                    <p className="mt-1 text-sm text-ink-500 dark:text-ink-400">
                      Free preview lessons can be watched without enrollment.
                    </p>
                  </div>
                  <Badge variant="success">{course.lessons.filter((lesson) => lesson.isFree).length} free preview lessons</Badge>
                </div>

                {sortedLessons.length === 0 ? (
                  <div className="mt-5">
                    <EmptyState
                      title="Lessons are being prepared"
                      description="This course does not have published lessons yet. Check back soon."
                      action={<Link to="/packages" className={buttonClasses('outline', 'sm')}>Browse packages</Link>}
                    />
                  </div>
                ) : (
                  <Stagger as="ol" className="mt-6 divide-y divide-ink-200/60 dark:divide-ink-800">
                    {sortedLessons.map((lesson, index) => (
                      <StaggerItem as="li" key={lesson.id} className="py-5 first:pt-0 last:pb-0">
                        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                          <span
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink-100 text-sm font-semibold text-ink-600 dark:bg-ink-800 dark:text-ink-300"
                            aria-hidden="true"
                          >
                            {index + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="font-semibold text-ink-950 dark:text-white">{lesson.title}</h3>
                              {lesson.isFree ? (
                                <Badge variant="success"><PlayCircle className="h-3 w-3" aria-hidden="true" /> Free preview</Badge>
                              ) : (
                                <Badge><Lock className="h-3 w-3" aria-hidden="true" /> Locked</Badge>
                              )}
                            </div>
                            <p className="mt-1 text-sm leading-relaxed text-ink-500 dark:text-ink-300">{lesson.description}</p>
                            <p className="mt-1 flex items-center gap-1.5 text-xs text-ink-400 dark:text-ink-500">
                              <Clock className="h-3.5 w-3.5" aria-hidden="true" /> {formatDuration(lesson.durationSeconds)}
                            </p>

                            {lesson.isFree ? (
                              <button
                                type="button"
                                className={buttonClasses('secondary', 'sm', 'mt-3')}
                                aria-expanded={activePreview === lesson.id}
                                aria-controls={`preview-${lesson.id}`}
                                onClick={() => setActivePreview((current) => (current === lesson.id ? null : lesson.id))}
                              >
                                <PlayCircle className="h-4 w-4" aria-hidden="true" />
                                {activePreview === lesson.id ? 'Hide preview' : 'Watch free preview'}
                              </button>
                            ) : (
                              <div className="mt-3 flex flex-wrap items-center gap-2">
                                <Lock className="h-4 w-4 text-ink-400" aria-hidden="true" />
                                <Link to={packagePath} className={buttonClasses('outline', 'sm')}>
                                  Buy a package to unlock
                                </Link>
                              </div>
                            )}
                          </div>
                        </div>

                        {lesson.isFree && (
                          <div id={`preview-${lesson.id}`} hidden={activePreview !== lesson.id} className="mt-4 pl-0 sm:pl-12">
                            {activePreview === lesson.id && <PreviewPlayer lesson={lesson} />}
                          </div>
                        )}
                      </StaggerItem>
                    ))}
                  </Stagger>
                )}
              </CardBody>
            </Card>
          </div>

          {/* ---------- Access sidebar ---------- */}
          <div>
            <Card className="lg:sticky lg:top-24">
              <CardBody className="p-6">
                <h2 className="text-lg font-bold text-ink-950 dark:text-white">Unlock the full course</h2>
                <p className="mt-2 text-sm leading-relaxed text-ink-500 dark:text-ink-300">
                  Free previews are open to everyone. All lessons become available after you buy a package that includes
                  this course.
                </p>

                {packagesQuery.isLoading && (
                  <div className="mt-5 space-y-2" aria-busy="true">
                    <Skeleton className="h-12 w-full rounded-xl" />
                    <Skeleton className="h-4 w-2/3" />
                  </div>
                )}
                {packagesQuery.isError && (
                  <div className="mt-5">
                    <ErrorState
                      message={errorMessage(packagesQuery.error)}
                      onRetry={() => void packagesQuery.refetch()}
                    />
                  </div>
                )}
                {!packagesQuery.isLoading && !packagesQuery.isError && !parentPackage && (
                  <div className="mt-5">
                    <p className="text-sm text-ink-500 dark:text-ink-400">
                      No active package currently includes this course.
                    </p>
                  </div>
                )}
                {parentPackage && (
                  <div className="mt-5 rounded-xl border border-brand-200 bg-brand-50 p-4 dark:border-brand-800 dark:bg-brand-950/40">
                    <p className="text-xs font-semibold uppercase tracking-wide text-brand-700 dark:text-brand-300">Included in</p>
                    <p className="mt-1 font-semibold text-ink-950 dark:text-white">{parentPackage.name}</p>
                    <p className="mt-1 text-sm text-ink-600 dark:text-ink-300">
                      {parentPackage.courses.length} courses · one-level commission {parentPackage.commissionPercent}%
                    </p>
                    <Link to={packagePath} className={buttonClasses('primary', 'md', 'mt-4 w-full')}>
                      View package <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </div>
                )}

                <Link to="/dashboard" className={buttonClasses('outline', 'md', 'mt-3 w-full')}>
                  Already enrolled? Go to dashboard
                </Link>
                <div className="mt-5">
                  <InfoNote tone="info">
                    <ShieldCheck className="mr-1 inline h-4 w-4" aria-hidden="true" />
                    Your progress is saved as you complete lessons in the student dashboard.
                  </InfoNote>
                </div>
              </CardBody>
            </Card>
          </div>
        </Reveal>
      )}
    </div>
  );
}
