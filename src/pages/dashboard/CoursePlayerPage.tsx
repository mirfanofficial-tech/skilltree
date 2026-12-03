import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Lock,
  PlayCircle,
  VideoOff,
} from 'lucide-react';
import { CheckmarkDraw } from '@/components/animation/CheckmarkDraw';
import { Stagger, StaggerItem } from '@/components/animation/Stagger';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { InfoNote, PageHeader, ProgressBar } from '@/components/ui/Misc';
import { EmptyState, ErrorState, PageLoading } from '@/components/ui/States';
import { catalogService } from '@/services/catalogService';
import { userService } from '@/services/userService';
import type { Enrollment } from '@/types';
import { formatDuration, percent, titleCase } from '@/utils/format';
import { notify } from '@/utils/toast';
import { getEmbedUrl, isPlayableVideo } from '@/utils/video';

/**
 * Enrolled course player. The mock resolves courseBySlug by either slug or id,
 * so the dashboard route can use the course id directly.
 */
export default function CoursePlayerPage() {
  const { courseId = '' } = useParams<{ courseId: string }>();
  const queryClient = useQueryClient();
  const reduced = useReducedMotion();
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);

  const courseQuery = useQuery({
    queryKey: ['course', 'player', courseId],
    queryFn: () => catalogService.courseBySlug(courseId),
    enabled: Boolean(courseId),
  });
  const enrollmentQuery = useQuery({
    queryKey: ['enrollment', courseId],
    queryFn: () => userService.enrollmentForCourse(courseId),
    enabled: Boolean(courseId),
  });

  const lessons = useMemo(
    () => [...(courseQuery.data?.lessons ?? [])].sort((a, b) => a.sortOrder - b.sortOrder),
    [courseQuery.data],
  );

  // Start on the last lesson the student watched, or the first one.
  useEffect(() => {
    if (activeLessonId && lessons.some((lesson) => lesson.id === activeLessonId)) return;
    const last = lessons.find((lesson) => lesson.id === enrollmentQuery.data?.lastLessonId);
    setActiveLessonId(last?.id ?? lessons[0]?.id ?? null);
  }, [activeLessonId, lessons, enrollmentQuery.data?.lastLessonId]);

  const activeIndex = Math.max(
    0,
    lessons.findIndex((lesson) => lesson.id === activeLessonId),
  );
  const activeLesson = lessons[activeIndex];
  const enrollment = enrollmentQuery.data ?? null;
  const isEnrolled = Boolean(enrollment);
  const completedLessons = enrollment?.completedLessons ?? [];
  const isLessonComplete = Boolean(activeLesson && completedLessons.includes(activeLesson.id));
  const totalDuration = lessons.reduce((sum, lesson) => sum + lesson.durationSeconds, 0);

  const markComplete = useMutation({
    mutationFn: (lessonId: string) => userService.completeLesson({ courseId, lessonId }),
    onMutate: async (lessonId) => {
      await queryClient.cancelQueries({ queryKey: ['enrollment', courseId] });
      const previous = queryClient.getQueryData<Enrollment | null>(['enrollment', courseId]);
      queryClient.setQueryData<Enrollment | null>(['enrollment', courseId], (current) => {
        if (!current) return current;
        const nextCompleted = current.completedLessons.includes(lessonId)
          ? current.completedLessons
          : [...current.completedLessons, lessonId];
        return {
          ...current,
          completedLessons: nextCompleted,
          lastLessonId: lessonId,
          progressPercent: lessons.length
            ? Math.round((nextCompleted.length / lessons.length) * 100)
            : current.progressPercent,
        };
      });
      return { previous };
    },
    onError: (error: Error, _lessonId, context) => {
      if (context?.previous !== undefined) {
        queryClient.setQueryData(['enrollment', courseId], context.previous);
      }
      notify.error(error.message || 'We could not save your progress. Please try again.');
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(['enrollment', courseId], updated);
      void queryClient.invalidateQueries({ queryKey: ['enrollments'] });
      notify.success('Lesson marked as complete.');
    },
  });

  if (courseQuery.isLoading || enrollmentQuery.isLoading) {
    return <PageLoading label="Loading the course player…" />;
  }
  if (courseQuery.isError) {
    return (
      <ErrorState
        message={courseQuery.error.message || 'We could not load this course.'}
        onRetry={() => void courseQuery.refetch()}
      />
    );
  }
  if (enrollmentQuery.isError) {
    return (
      <ErrorState
        message={enrollmentQuery.error.message || 'We could not verify your enrollment.'}
        onRetry={() => void enrollmentQuery.refetch()}
      />
    );
  }
  if (!courseQuery.data) {
    return (
      <EmptyState
        title="Course not found"
        description="This course may have been removed or is no longer published."
        action={
          <Link to="/dashboard/courses">
            <Button>Back to my courses</Button>
          </Link>
        }
      />
    );
  }

  const course = courseQuery.data;
  const embedUrl = activeLesson ? getEmbedUrl(activeLesson.videoUrl) : null;
  const playableUrl = activeLesson && isPlayableVideo(activeLesson.videoUrl) ? activeLesson.videoUrl : null;

  return (
    <div className="space-y-6">
      <Link
        to="/dashboard/courses"
        className="inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-brand-600 dark:text-slate-400 dark:hover:text-brand-300"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> My courses
      </Link>

      <PageHeader
        eyebrow={`${course.category} · ${titleCase(course.level)}`}
        title={course.title}
        description={`Taught by ${course.instructor}`}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-5">
          <Card>
            <CardBody>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="font-medium text-slate-700 dark:text-slate-200">Your progress</span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {completedLessons.length} of {lessons.length} lessons complete
                </span>
              </div>
              <ProgressBar value={enrollment?.progressPercent ?? 0} showLabel />
            </CardBody>
          </Card>

          {!isEnrolled ? (
            <EmptyState
              icon={<Lock className="h-6 w-6" aria-hidden="true" />}
              title="Enrollment required"
              description="Purchase the package that includes this course to unlock the player and track your progress."
              action={
                <Link to={`/courses/${course.slug}`}>
                  <Button>View course details</Button>
                </Link>
              }
            />
          ) : (
            <Card className="overflow-hidden">
              {embedUrl ? (
                <iframe
                  src={`${embedUrl}?rel=0`}
                  title={activeLesson?.title || 'Lesson video'}
                  className="aspect-video w-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              ) : playableUrl ? (
                <video
                  src={playableUrl}
                  controls
                  preload="metadata"
                  aria-label={activeLesson?.title || 'Lesson video'}
                  className="aspect-video w-full bg-black"
                />
              ) : (
                <div className="flex aspect-video flex-col items-center justify-center gap-2 bg-slate-950 text-slate-300">
                  <VideoOff className="h-9 w-9" aria-hidden="true" />
                  <p className="text-sm font-medium">No video is available for this lesson yet.</p>
                </div>
              )}

              <CardBody className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-brand-600 dark:text-brand-300">
                      Lesson {activeIndex + 1} of {lessons.length}
                    </p>
                    <h2 className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">
                      {activeLesson?.title}
                    </h2>
                  </div>
                  {isLessonComplete && (
                    <Badge variant="success">
                      <CheckmarkDraw className="h-3 w-3" strokeWidth={3} /> Completed
                    </Badge>
                  )}
                </div>
                <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {activeLesson?.description || 'Watch the lesson, then mark it complete to update your progress.'}
                </p>

                <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={activeIndex <= 0}
                      onClick={() => setActiveLessonId(lessons[activeIndex - 1]?.id ?? null)}
                    >
                      <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Previous
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={activeIndex >= lessons.length - 1}
                      onClick={() => setActiveLessonId(lessons[activeIndex + 1]?.id ?? null)}
                    >
                      Next <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                  <Button
                    variant={isLessonComplete ? 'secondary' : 'primary'}
                    size="sm"
                    disabled={!activeLesson || isLessonComplete}
                    loading={markComplete.isPending}
                    onClick={() => activeLesson && markComplete.mutate(activeLesson.id)}
                  >
                    {isLessonComplete ? (
                      <>
                        <CheckmarkDraw className="h-4 w-4" /> Completed
                      </>
                    ) : (
                      'Mark complete'
                    )}
                  </Button>
                </div>
              </CardBody>
            </Card>
          )}

          <InfoNote tone="info">
            Progress is saved automatically when you mark a lesson complete. You can return to any lesson at any time.
          </InfoNote>
        </div>

        <Card className="h-fit">
          <CardHeader
            title="Course lessons"
            description={`${lessons.length} lessons · ${formatDuration(totalDuration)}`}
          />
          <CardBody className="p-2">
            {lessons.length === 0 ? (
              <EmptyState title="No lessons" description="Lessons will appear here once they are published." />
            ) : (
              <nav aria-label="Course lessons" className="space-y-1">
                <Stagger className="space-y-1">
                {lessons.map((lesson, index) => {
                  const selected = lesson.id === activeLesson?.id;
                  const done = completedLessons.includes(lesson.id);
                  return (
                    <StaggerItem key={lesson.id} y={12}>
                      <span className="relative block">
                      {selected && (
                        <motion.span
                          aria-hidden="true"
                          className="absolute inset-y-1 left-0 w-1 rounded-full bg-brand-500"
                          layoutId={reduced ? undefined : 'current-lesson-bar'}
                          initial={{ opacity: 0, scaleY: reduced ? 1 : 0.6 }}
                          animate={{ opacity: 1, scaleY: 1 }}
                          transition={{ duration: reduced ? 0 : 0.2, ease: 'easeOut' }}
                        />
                      )}
                    <button
                      type="button"
                      disabled={!isEnrolled}
                      aria-current={selected ? 'step' : undefined}
                      onClick={() => setActiveLessonId(lesson.id)}
                      className={`flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
                        selected
                          ? 'bg-brand-50 dark:bg-brand-950/60'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      } ${!isEnrolled ? 'cursor-not-allowed opacity-70' : ''}`}
                    >
                      <span
                        className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                          done
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                            : selected
                              ? 'bg-brand-600 text-white'
                              : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                        aria-hidden="true"
                      >
                        {done ? <CheckmarkDraw className="h-3.5 w-3.5" strokeWidth={3} /> : !isEnrolled ? <Lock className="h-3 w-3" /> : index + 1}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-slate-800 dark:text-slate-100">
                          {lesson.title}
                        </span>
                        <span className="mt-0.5 flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                          <PlayCircle className="h-3 w-3" aria-hidden="true" />
                          {formatDuration(lesson.durationSeconds)}
                          {lesson.isFree && !isEnrolled ? ' · Free preview' : ''}
                        </span>
                      </span>
                    </button>
                      </span>
                    </StaggerItem>
                  );
                })}
                </Stagger>
              </nav>
            )}
          </CardBody>
        </Card>
      </div>

      {isEnrolled && (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Overall completion: {percent(enrollment?.progressPercent ?? 0)}
        </p>
      )}
    </div>
  );
}
