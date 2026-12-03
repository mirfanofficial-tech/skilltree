import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowDown, ArrowLeft, ArrowUp, Plus, Save, Trash2 } from 'lucide-react';
import { z } from 'zod';
import type { CourseInput } from '@/types';
import { adminService } from '@/services/adminService';
import { SectionReveal } from '@/components/animation/SectionReveal';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Checkbox, FormField, Input, Select, Textarea } from '@/components/ui/FormField';
import { InfoNote, PageHeader } from '@/components/ui/Misc';
import { EmptyState, ErrorState, PageLoading } from '@/components/ui/States';
import { notify } from '@/utils/toast';
import { slugify } from '@/utils/format';

const lessonSchema = z.object({
  title: z.string().trim().min(1, 'Lesson title is required.'),
  description: z.string().trim(),
  videoUrl: z
    .string()
    .trim()
    .refine((value) => !value || /^https?:\/\//i.test(value) || value.startsWith('/'), 'Enter a valid video URL.'),
  // Editors enter minutes; the payload stores seconds.
  durationMinutes: z.number({ invalid_type_error: 'Enter the duration in minutes.' }).min(0, 'Cannot be negative.'),
  isFree: z.boolean(),
  sortOrder: z.number({ invalid_type_error: 'Enter a valid number.' }).int().min(0, 'Must be zero or greater.'),
});

const schema = z.object({
  title: z.string().trim().min(2, 'Enter a course title.'),
  slug: z
    .string()
    .trim()
    .min(1, 'Slug is required.')
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and hyphens.'),
  description: z.string().trim().min(10, 'Add a short description (at least 10 characters).'),
  category: z.string().trim().min(1, 'Enter a category.'),
  level: z.enum(['beginner', 'intermediate', 'advanced']),
  instructor: z.string().trim().min(2, 'Enter the instructor name.'),
  status: z.enum(['draft', 'published']),
  sortOrder: z.number({ invalid_type_error: 'Enter a valid number.' }).int().min(0, 'Must be zero or greater.'),
  lessons: z.array(lessonSchema),
});

type FormValues = z.infer<typeof schema>;

const emptyLesson = (sortOrder: number): FormValues['lessons'][number] => ({
  title: '',
  description: '',
  videoUrl: '',
  durationMinutes: 0,
  isFree: false,
  sortOrder,
});

export default function CourseFormPage() {
  const { id } = useParams<{ id: string }>();
  const isEditing = Boolean(id);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // The admin list includes drafts, which are hidden from the public catalog.
  const {
    data: existingCourse,
    isLoading: isCourseLoading,
    isError: isCourseError,
    error: courseError,
    refetch: refetchCourse,
  } = useQuery({
    queryKey: ['admin', 'course', id],
    enabled: isEditing,
    queryFn: async () => {
      const result = await adminService.courses({ page: 1, pageSize: 100 });
      const found = result.items.find((item) => item.id === id);
      if (!found) throw new Error('Course not found.');
      return found;
    },
  });

  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    getValues,
    watch,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: '',
      slug: '',
      description: '',
      category: '',
      level: 'beginner',
      instructor: '',
      status: 'draft',
      sortOrder: 1,
      lessons: [emptyLesson(1)],
    },
  });

  const { fields, append, remove, move } = useFieldArray({ control, name: 'lessons' });
  const title = watch('title');

  // New courses get a URL-friendly slug from the title; edits keep their existing slug.
  useEffect(() => {
    if (!isEditing) setValue('slug', slugify(title), { shouldValidate: title.length > 0 });
  }, [title, isEditing, setValue]);

  useEffect(() => {
    if (!existingCourse) return;
    reset({
      title: existingCourse.title,
      slug: existingCourse.slug,
      description: existingCourse.description,
      category: existingCourse.category,
      level: existingCourse.level,
      instructor: existingCourse.instructor,
      status: existingCourse.status,
      sortOrder: existingCourse.sortOrder,
      lessons: existingCourse.lessons.length
        ? existingCourse.lessons.map((lesson, index) => ({
            title: lesson.title,
            description: lesson.description,
            videoUrl: lesson.videoUrl,
            durationMinutes: Math.round(lesson.durationSeconds / 60),
            isFree: lesson.isFree,
            sortOrder: lesson.sortOrder || index + 1,
          }))
        : [emptyLesson(1)],
    });
  }, [existingCourse, reset]);

  const mutation = useMutation({
    mutationFn: (payload: CourseInput) =>
      isEditing && id ? adminService.updateCourse(id, payload) : adminService.createCourse(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'courses'] });
      queryClient.invalidateQueries({ queryKey: ['catalog'] });
      notify.success(isEditing ? 'Course updated.' : 'Course created.');
      navigate('/admin/courses');
    },
    onError: (err: Error) => notify.error(err.message || 'Could not save the course.'),
  });

  const handleMove = (from: number, to: number) => {
    if (to < 0 || to >= fields.length) return;
    move(from, to);
    // Keep the visible sort order in sync with the new position.
    getValues('lessons').forEach((_, index) => {
      setValue(`lessons.${index}.sortOrder`, index + 1, { shouldDirty: true });
    });
  };

  const onSubmit = (values: FormValues) => {
    const payload: CourseInput = {
      title: values.title,
      slug: values.slug,
      description: values.description,
      category: values.category,
      level: values.level,
      instructor: values.instructor,
      status: values.status,
      sortOrder: values.sortOrder,
      lessons: values.lessons.map((lesson, index) => ({
        title: lesson.title,
        description: lesson.description,
        videoUrl: lesson.videoUrl,
        durationSeconds: Math.round(lesson.durationMinutes * 60),
        isFree: lesson.isFree,
        sortOrder: lesson.sortOrder > 0 ? lesson.sortOrder : index + 1,
      })),
    };
    mutation.mutate(payload);
  };

  if (isEditing && isCourseLoading) return <PageLoading label="Loading course" />;

  if (isEditing && isCourseError) {
    return (
      <ErrorState
        message={courseError instanceof Error ? courseError.message : 'We could not load this course.'}
        onRetry={() => void refetchCourse()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administration"
        title={isEditing ? 'Edit course' : 'New course'}
        description="Write the course details and build its lesson list."
        actions={
          <Link to="/admin/courses" className={buttonClasses('outline', 'sm')}>
            <ArrowLeft className="h-4 w-4" /> Back to courses
          </Link>
        }
      />

      {mutation.isError && (
        <div role="alert">
          <InfoNote tone="warning">
            {mutation.error instanceof Error ? mutation.error.message : 'The course could not be saved.'}
          </InfoNote>
        </div>
      )}

      <Card>
        <CardHeader title="Course details" description="Published courses appear in the public catalog." />
        <CardBody>
          <form onSubmit={handleSubmit(onSubmit)} noValidate aria-busy={mutation.isPending}>
            <fieldset disabled={mutation.isPending} className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Title" htmlFor="course-title" required error={errors.title?.message}>
                  <Input id="course-title" {...register('title')} placeholder="e.g. React From Scratch" />
                </FormField>
                <FormField
                  label="Slug"
                  htmlFor="course-slug"
                  required
                  error={errors.slug?.message}
                  hint={isEditing ? 'Keep the existing slug so saved links keep working.' : 'Generated from the title.'}
                >
                  <Input id="course-slug" {...register('slug')} placeholder="react-from-scratch" />
                </FormField>
              </div>

              <FormField label="Description" htmlFor="course-description" required error={errors.description?.message}>
                <Textarea id="course-description" rows={4} {...register('description')} />
              </FormField>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <FormField label="Category" htmlFor="course-category" required error={errors.category?.message}>
                  <Input id="course-category" {...register('category')} placeholder="Development" />
                </FormField>
                <FormField label="Level" htmlFor="course-level" required error={errors.level?.message}>
                  <Select id="course-level" {...register('level')}>
                    <option value="beginner">Beginner</option>
                    <option value="intermediate">Intermediate</option>
                    <option value="advanced">Advanced</option>
                  </Select>
                </FormField>
                <FormField label="Instructor" htmlFor="course-instructor" required error={errors.instructor?.message}>
                  <Input id="course-instructor" {...register('instructor')} />
                </FormField>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Status" htmlFor="course-status" error={errors.status?.message}>
                  <Select id="course-status" {...register('status')}>
                    <option value="draft">Draft</option>
                    <option value="published">Published</option>
                  </Select>
                </FormField>
                <FormField label="Sort order" htmlFor="course-sort-order" error={errors.sortOrder?.message}>
                  <Input
                    id="course-sort-order"
                    type="number"
                    min="0"
                    step="1"
                    {...register('sortOrder', { valueAsNumber: true })}
                  />
                </FormField>
              </div>

              <SectionReveal index={0} aria-labelledby="lessons-heading" className="space-y-4 border-t border-slate-100 pt-6 dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 id="lessons-heading" className="text-base font-semibold text-slate-900 dark:text-white">
                      Lessons
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Enter durations in minutes; they are saved as seconds. Free lessons can be previewed before purchase.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => append(emptyLesson(fields.length + 1))}
                  >
                    <Plus className="h-4 w-4" /> Add lesson
                  </Button>
                </div>

                {typeof errors.lessons?.message === 'string' && (
                  <p className="text-xs font-medium text-rose-600 dark:text-rose-400" role="alert">
                    {errors.lessons.message}
                  </p>
                )}

                {fields.length === 0 ? (
                  <EmptyState
                    title="No lessons yet"
                    description="Add a lesson to publish this course."
                    action={
                      <Button type="button" size="sm" onClick={() => append(emptyLesson(1))}>
                        <Plus className="h-4 w-4" /> Add lesson
                      </Button>
                    }
                  />
                ) : (
                  fields.map((field, index) => (
                    <div
                      key={field.id}
                      className="rounded-xl border border-slate-200 p-4 dark:border-slate-800"
                      aria-label={`Lesson ${index + 1}`}
                    >
                      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">Lesson {index + 1}</span>
                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            aria-label={`Move lesson ${index + 1} up`}
                            disabled={index === 0}
                            onClick={() => handleMove(index, index - 1)}
                          >
                            <ArrowUp className="h-4 w-4" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            aria-label={`Move lesson ${index + 1} down`}
                            disabled={index === fields.length - 1}
                            onClick={() => handleMove(index, index + 1)}
                          >
                            <ArrowDown className="h-4 w-4" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            aria-label={`Remove lesson ${index + 1}`}
                            onClick={() => remove(index)}
                          >
                            <Trash2 className="h-4 w-4 text-rose-500" />
                          </Button>
                        </div>
                      </div>

                      <div className="grid gap-4 sm:grid-cols-2">
                        <FormField
                          label="Title"
                          htmlFor={`lesson-title-${index}`}
                          required
                          error={errors.lessons?.[index]?.title?.message}
                        >
                          <Input id={`lesson-title-${index}`} {...register(`lessons.${index}.title`)} />
                        </FormField>
                        <FormField
                          label="Duration (minutes)"
                          htmlFor={`lesson-duration-${index}`}
                          error={errors.lessons?.[index]?.durationMinutes?.message}
                        >
                          <Input
                            id={`lesson-duration-${index}`}
                            type="number"
                            min="0"
                            step="1"
                            {...register(`lessons.${index}.durationMinutes`, { valueAsNumber: true })}
                          />
                        </FormField>
                        <FormField
                          label="Description"
                          htmlFor={`lesson-description-${index}`}
                          className="sm:col-span-2"
                          error={errors.lessons?.[index]?.description?.message}
                        >
                          <Textarea id={`lesson-description-${index}`} rows={2} {...register(`lessons.${index}.description`)} />
                        </FormField>
                        <FormField
                          label="Video URL"
                          htmlFor={`lesson-video-${index}`}
                          className="sm:col-span-2"
                          error={errors.lessons?.[index]?.videoUrl?.message}
                          hint="Optional while drafting. YouTube or other embeddable URLs work."
                        >
                          <Input
                            id={`lesson-video-${index}`}
                            type="url"
                            placeholder="https://…"
                            {...register(`lessons.${index}.videoUrl`)}
                          />
                        </FormField>
                        <FormField
                          label="Sort order"
                          htmlFor={`lesson-order-${index}`}
                          error={errors.lessons?.[index]?.sortOrder?.message}
                        >
                          <Input
                            id={`lesson-order-${index}`}
                            type="number"
                            min="0"
                            step="1"
                            {...register(`lessons.${index}.sortOrder`, { valueAsNumber: true })}
                          />
                        </FormField>
                        <div className="flex items-end pb-2">
                          <Checkbox
                            label="Free preview lesson"
                            {...register(`lessons.${index}.isFree`)}
                          />
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </SectionReveal>

              <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-5 dark:border-slate-800">
                <Button type="submit" loading={mutation.isPending}>
                  <Save className="h-4 w-4" /> {isEditing ? 'Save changes' : 'Create course'}
                </Button>
                <Link to="/admin/courses" className={buttonClasses('ghost', 'md')}>
                  Cancel
                </Link>
              </div>
            </fieldset>
          </form>
        </CardBody>
      </Card>
    </div>
  );
}
