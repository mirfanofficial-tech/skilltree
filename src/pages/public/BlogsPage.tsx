import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { SectionReveal } from '@/components/animation/SectionReveal';
import { Reveal } from '@/components/animation/Reveal';
import { Stagger, StaggerItem } from '@/components/animation/Stagger';
import { Badge } from '@/components/ui/Badge';
import { Card, CardBody } from '@/components/ui/Card';
import { CourseThumb } from '@/components/ui/CourseThumb';
import { PageHeader } from '@/components/ui/Misc';
import { formatDuration } from '@/utils/format';
import { catalogService } from '@/services/catalogService';
import { errorMessage } from '@/services/errors';
import { plainText } from '@/utils/richText';

export default function BlogsPage() {
  const blogQuery = useQuery({
    queryKey: ['blogs', 'published', 'public'],
    queryFn: () => catalogService.courses({ publishedOnly: true }),
  });

  const isLoading = blogQuery.isLoading;
  const isError = blogQuery.isError;
  const blogs = blogQuery.data ?? [];

  return (
    <div className="container-page py-12 sm:py-16">
      <Reveal>
        <PageHeader
          eyebrow="From the blog"
          title="Ideas worth putting to work"
          description="Short, practical reads on learning, freelancing and earning through skills you can show."
        />
      </Reveal>

      <SectionReveal index={1} id="blog" className="mt-10 scroll-mt-28" aria-label="Blog posts">
        <div aria-busy={isLoading}>
          {isLoading && <p className="py-12 text-center text-sm text-ink-500">Loading blog posts…</p>}
          {isError && (
            <div className="py-12 text-center">
              <p className="text-error">{errorMessage(blogQuery.error)}</p>
            </div>
          )}
          {!isLoading && !isError && blogs.length === 0 && (
            <div className="rounded-3xl border border-ink-200/70 bg-white py-12 text-center text-sm text-ink-500 dark:border-ink-800 dark:bg-ink-900">
              <p>No blog posts yet. Check back soon!</p>
            </div>
          )}
          {!isLoading && !isError && blogs.length > 0 && (
            <Stagger className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {blogs.slice(0, 6).map((course) => {
                const totalSeconds = course.lessons.reduce((sum, lesson) => sum + lesson.durationSeconds, 0);
                return (
                  <StaggerItem key={course.id} className="h-full">
                    <Card interactive className="group flex h-full flex-col overflow-hidden">
                      <Link to={`/courses/${course.slug}`} aria-label={`View ${course.title}`}>
                        <CourseThumb
                          title={course.title}
                          src={course.thumbnail}
                          className="h-36 w-full transition-transform duration-500 group-hover:scale-105 motion-reduce:transform-none"
                        />
                      </Link>
                      <CardBody className="flex flex-1 flex-col p-6">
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
