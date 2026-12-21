import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Save } from 'lucide-react';
import { z } from 'zod';
import type { CourseInput, LessonDraft } from '@/types';
import { adminService } from '@/services/adminService';
import { LessonManager } from '@/components/admin/LessonManager';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { FormField, Input, Select } from '@/components/ui/FormField';
import { InfoNote, PageHeader } from '@/components/ui/Misc';
import { ErrorState, PageLoading } from '@/components/ui/States';
import { RichTextEditor } from '@/components/admin/RichTextEditor';
import { ThumbnailField } from '@/components/admin/ThumbnailField';
import { plainText } from '@/utils/richText';
import { notify } from '@/utils/toast';
import { slugify } from '@/utils/format';

const schema = z.object({
  title: z.string().trim().min(2, 'Enter a course title.'),
  slug: z
    .string()
    .trim()
    .min(1, 'Slug is required.')
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and hyphens.'),
  description: z.string().refine((value) => plainText(value).length >= 10, 'Add a short description (at least 10 characters).'),
  category: z.string().trim().min(1, 'Enter a category.'),
  level: z.enum(['beginner', 'intermediate', 'advanced']),
  instructor: z.string().trim().min(2, 'Enter the instructor name.'),
  status: z.enum(['draft', 'published']),
  sortOrder: z.number({ invalid_type_error: 'Enter a valid number.' }).int().min(0, 'Must be zero or greater.'),
});

type FormValues = z.infer<typeof schema>;

/** The list as the server expects it, numbered by its order on screen. */
const numbered = (lessons: LessonDraft[]) => lessons.map((lesson, index) => ({ ...lesson, sortOrder: index + 1 }));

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
    },
  });

  const [lessons, setLessons] = useState<LessonDraft[]>([]);
  const [thumbnail, setThumbnail] = useState({ key: '', url: '' });
  const [uploading, setUploading] = useState(false);
  /** The course already copied into the form, so a refetch cannot undo unsaved typing. */
  const loaded = useRef<string>();
  const title = watch('title');

  // New courses get a URL-friendly slug from the title; edits keep their existing slug.
  useEffect(() => {
    if (!isEditing) setValue('slug', slugify(title), { shouldValidate: title.length > 0 });
  }, [title, isEditing, setValue]);

  useEffect(() => {
    if (!existingCourse || loaded.current === existingCourse.id) return;
    loaded.current = existingCourse.id;
    reset({
      title: existingCourse.title,
      slug: existingCourse.slug,
      description: existingCourse.description,
      category: existingCourse.category,
      level: existingCourse.level,
      instructor: existingCourse.instructor,
      status: existingCourse.status,
      sortOrder: existingCourse.sortOrder,
    });
    setThumbnail({ key: existingCourse.thumbnailKey ?? '', url: existingCourse.thumbnail ?? '' });
    setLessons([...existingCourse.lessons].sort((x, y) => x.sortOrder - y.sortOrder));
  }, [existingCourse, reset]);

  // On an existing course, lesson changes are saved as they are made.
  const lessonMutation = useMutation({
    mutationFn: (next: LessonDraft[]) => adminService.saveLessons(id!, numbered(next)),
    onSuccess: (course) => {
      setLessons(course.lessons);
      queryClient.setQueryData(['admin', 'course', id], course);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'courses'] });
      void queryClient.invalidateQueries({ queryKey: ['catalog'] });
    },
    onError: (err: Error) => notify.error(err.message || 'Could not save the lesson.'),
  });

  const changeLessons = async (next: LessonDraft[], message: string) => {
    if (!isEditing) {
      setLessons(next);
      return true;
    }
    try {
      await lessonMutation.mutateAsync(next);
      notify.success(message);
      return true;
    } catch {
      return false;
    }
  };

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

  const onSubmit = (values: FormValues) => {
    const payload: CourseInput = {
      title: values.title,
      slug: values.slug,
      description: values.description,
      category: values.category,
      level: values.level,
      instructor: values.instructor,
      thumbnail: thumbnail.key,
      status: values.status,
      sortOrder: values.sortOrder,
      lessons: numbered(lessons),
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

              <FormField label="Thumbnail" htmlFor="course-thumbnail" hint="Shown on course cards, the course page and shared links.">
                <ThumbnailField
                  value={thumbnail.key}
                  preview={thumbnail.url}
                  onChange={(key, url) => setThumbnail({ key, url })}
                  onBusy={setUploading}
                />
              </FormField>

              <FormField label="Description" htmlFor="course-description" required error={errors.description?.message}>
                <Controller
                  control={control}
                  name="description"
                  render={({ field }) => (
                    <RichTextEditor id="course-description" value={field.value} onChange={field.onChange} invalid={Boolean(errors.description)} placeholder="Course description" />
                  )}
                />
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


              <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-5 dark:border-slate-800">
                <Button type="submit" loading={mutation.isPending} disabled={uploading}>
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

      <Card>
        <CardHeader
          title="Lessons"
          description={
            isEditing
              ? 'Changes to lessons are saved straight away.'
              : 'Added lessons are saved when you create the course.'
          }
        />
        <CardBody>
          <LessonManager lessons={lessons} onChange={changeLessons} saving={lessonMutation.isPending} />
        </CardBody>
      </Card>
    </div>
  );
}
