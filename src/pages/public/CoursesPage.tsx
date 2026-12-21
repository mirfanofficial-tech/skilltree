import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { SectionReveal } from '@/components/animation/SectionReveal';
import { Reveal } from '@/components/animation/Reveal';
import { Stagger, StaggerItem } from '@/components/animation/Stagger';
import { Badge } from '@/components/ui/Badge';
import { Card, CardBody } from '@/components/ui/Card';
import { CourseThumb } from '@/components/ui/CourseThumb';
import { PageHeader } from '@/components/ui/Misc';
import { buttonClasses } from '@/components/ui/Button';
import { formatDuration } from '@/utils/format';
import { catalogService } from '@/services/catalogService';
import { errorMessage } from '@/services/errors';
import { plainText } from '@/utils/richText';

export default function CoursesPage() {
  const coursesQuery = useQuery({
    queryKey: ['courses', 'published', 'public'],
    queryFn: () => catalogService.courses({ publishedOnly: true }),
  });

  const isLoading = coursesQuery.isLoading;
  const isError = coursesQuery.isError;
  const courses = coursesQuery.data ?? [];

  return (
    <div className="container-page py-12 sm:py-16">
      <Reveal>
        <PageHeader
          eyebrow="Popular courses"
          title="Learn one skill at a time"
          description="Preview a lesson, check the level, then pick a package that includes the courses you need."
          actions={
            <Link to="/packages" className={buttonClasses('outline', 'md')}>
              See all bundles <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          }
        />
      </Reveal>

      <SectionReveal index={2} id="courses" className="mt-10 scroll-mt-28" aria-label="Published courses">
        <div aria-busy={isLoading}>
          {isLoading && <p className="py-12 text-center text-sm text-ink-500">Loading courses…</p>}
          {isError && (
            <div>
              <p className="text-error py-12 text-center">{errorMessage(coursesQuery.error)}</p>
            </div>
          )}
          {!isLoading && !isError && courses.length === 0 && (
            <div className="rounded-3xl border border-ink-200/70 bg-white py-12 text-center text-sm text-ink-500 dark:border-ink-800 dark:bg-ink-900">
              <p>No courses yet. Check back soon!</p>
            </div>
          )}
          {!isLoading && !isError && courses.length > 0 && (
            <Stagger className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {courses.slice(0, 12).map((course) => {
                const totalSeconds = course.lessons.reduce((sum, lesson) => sum + lesson.durationSeconds, 0);
                return (
                  <StaggerItem key={course.id} className="h-full">
                    <Card interactive className="group h-full overflow-hidden" data-cursor="view">
                      <Link to={`/courses/${course.slug}`} aria-label={`View ${course.title}`}>
                        <CourseThumb
                          title={course.title}
                          src={course.thumbnail}
                          className="h-40 w-full transition-transform duration-500 group-hover:scale-105 motion-reduce:transform-none"
                        />
                      </Link>
                      <CardBody className="p-6">
                        <div className="flex flex-wrap gap-2">
                          <Badge variant="brand">{course.category}</Badge>
                          <Badge>{course.level}</Badge>
                        </div>
                        <h2 className="mt-4 font-display text-lg font-semibold leading-snug tracking-tight text-ink-950 dark:text-white">
                          <Link
                            to={`/courses/${course.slug}`}
                            className="transition-colors duration-200 hover:text-brand-700 dark:hover:text-accent-300"
                          >
                            {course.title}
                          </Link>
                        </h2>
                        <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-ink-500 dark:text-ink-300">
                          {plainText(course.description)}
                        </p>
                        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-ink-100 pt-4 text-[11px] font-medium text-ink-500 dark:border-ink-800 dark:text-ink-400">
                          <span>{course.lessons.length} lessons · {formatDuration(totalSeconds)}</span>
                          <span>by {course.instructor}</span>
                        </div>
                      </CardBody>
                    </Card>
                  </StaggerItem>
                );
              })}
            </Stagger>
          )}
        </div>
      </SectionReveal>
    </div>
  );
}
