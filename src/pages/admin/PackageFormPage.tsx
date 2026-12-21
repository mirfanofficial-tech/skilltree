import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Save } from 'lucide-react';
import { z } from 'zod';
import type { PackageInput } from '@/types';
import { adminService } from '@/services/adminService';
import { catalogService } from '@/services/catalogService';
import { ThumbnailField } from '@/components/admin/ThumbnailField';
import { RichTextEditor } from '@/components/admin/RichTextEditor';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Checkbox, FormField, Input, Select } from '@/components/ui/FormField';
import { InfoNote, PageHeader } from '@/components/ui/Misc';
import { ErrorState, PageLoading, Skeleton } from '@/components/ui/States';
import { plainText } from '@/utils/richText';
import { notify } from '@/utils/toast';
import { slugify } from '@/utils/format';

const schema = z.object({
  name: z.string().trim().min(2, 'Enter a package name.'),
  slug: z
    .string()
    .trim()
    .min(1, 'Slug is required.')
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and hyphens.'),
  description: z.string().refine((value) => plainText(value).length >= 10, 'Add a short description (at least 10 characters).'),
  price: z.number({ invalid_type_error: 'Enter a valid price.' }).min(0, 'Price cannot be negative.'),
  commissionPercent: z
    .number({ invalid_type_error: 'Enter a commission percentage.' })
    .min(0, 'Minimum is 0%.')
    .max(100, 'Maximum is 100%.'),
  networkMarketing: z.boolean(),
  teamCommissionEnabled: z.boolean(),
  teamCommissionPercent: z
    .number({ invalid_type_error: 'Enter a team commission percentage.' })
    .min(0, 'Minimum is 0%.')
    .max(100, 'Maximum is 100%.'),
  courseIds: z.array(z.string()).min(1, 'Select at least one course.'),
  status: z.enum(['active', 'inactive']),
  featured: z.boolean(),
  sortOrder: z.number({ invalid_type_error: 'Enter a valid number.' }).int().min(0, 'Must be zero or greater.'),
}).superRefine((values, ctx) => {
  if (values.teamCommissionEnabled && values.teamCommissionPercent <= 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['teamCommissionPercent'],
      message: 'Enter a team commission greater than 0%.',
    });
  }
});

type FormValues = z.infer<typeof schema>;

export default function PackageFormPage() {
  const { id } = useParams<{ id: string }>();
  const isEditing = Boolean(id);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // The admin list is the source of truth for editing; it includes inactive packages too.
  const {
    data: existingPackage,
    isLoading: isPackageLoading,
    isError: isPackageError,
    error: packageError,
    refetch: refetchPackage,
  } = useQuery({
    queryKey: ['admin', 'package', id],
    enabled: isEditing,
    queryFn: async () => {
      const result = await adminService.packages({ page: 1, pageSize: 100 });
      const found = result.items.find((item) => item.id === id);
      if (!found) throw new Error('Package not found.');
      return found;
    },
  });

  const {
    data: courses,
    isLoading: areCoursesLoading,
    isError: areCoursesError,
    error: coursesError,
    refetch: refetchCourses,
  } = useQuery({
    queryKey: ['catalog', 'courses', 'all'],
    queryFn: () => catalogService.courses(),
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
      name: '',
      slug: '',
      description: '',
      price: 0,
      commissionPercent: 15,
      networkMarketing: false,
      teamCommissionEnabled: false,
      teamCommissionPercent: 0,
      courseIds: [],
      status: 'active',
      featured: false,
      sortOrder: 1,
    },
  });

  const name = watch('name');
  const teamCommissionEnabled = watch('teamCommissionEnabled');
  // Slugs follow the name automatically for new packages; editors keep their stable slug.
  useEffect(() => {
    if (!isEditing) setValue('slug', slugify(name), { shouldValidate: name.length > 0 });
  }, [name, isEditing, setValue]);

  useEffect(() => {
    if (!existingPackage) return;
    setThumbnail({ key: existingPackage.thumbnailKey ?? '', url: existingPackage.thumbnail ?? '' });
    reset({
      name: existingPackage.name,
      slug: existingPackage.slug,
      description: existingPackage.description,
      price: existingPackage.price,
      commissionPercent: existingPackage.commissionPercent,
      networkMarketing: existingPackage.networkMarketing ?? false,
      teamCommissionEnabled: (existingPackage.teamCommissionPercent ?? 0) > 0,
      teamCommissionPercent: existingPackage.teamCommissionPercent ?? 0,
      courseIds: existingPackage.courseIds,
      status: existingPackage.status,
      featured: existingPackage.featured,
      sortOrder: existingPackage.sortOrder,
    });
  }, [existingPackage, reset]);

  const mutation = useMutation({
    mutationFn: (payload: PackageInput) =>
      isEditing && id ? adminService.updatePackage(id, payload) : adminService.createPackage(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'packages'] });
      queryClient.invalidateQueries({ queryKey: ['catalog'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
      notify.success(isEditing ? 'Package updated.' : 'Package created.');
      navigate('/admin/packages');
    },
    onError: (err: Error) => notify.error(err.message || 'Could not save the package.'),
  });

  const [thumbnail, setThumbnail] = useState({ key: '', url: '' });
  const [uploading, setUploading] = useState(false);

  const onSubmit = (values: FormValues) => {
    const { teamCommissionEnabled: enabled, ...rest } = values;
    const payload: PackageInput = {
      ...rest,
      thumbnail: thumbnail.key,
      teamCommissionPercent: enabled ? values.teamCommissionPercent : 0,
    };
    mutation.mutate(payload);
  };

  if (isEditing && isPackageLoading) return <PageLoading label="Loading package" />;

  if (isEditing && isPackageError) {
    return (
      <ErrorState
        message={packageError instanceof Error ? packageError.message : 'We could not load this package.'}
        onRetry={() => void refetchPackage()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administration"
        title={isEditing ? 'Edit package' : 'New package'}
        description="Bundle courses and set the price and commission earned on each sale."
        actions={
          <Link to="/admin/packages" className={buttonClasses('outline', 'sm')}>
            <ArrowLeft className="h-4 w-4" /> Back to packages
          </Link>
        }
      />

      {mutation.isError && (
        <div role="alert">
          <InfoNote tone="warning">
            {mutation.error instanceof Error ? mutation.error.message : 'The package could not be saved.'}
          </InfoNote>
        </div>
      )}

      <Card>
        <CardHeader
          title="Package details"
          description="Changes to commission apply to future orders only."
        />
        <CardBody>
          <form onSubmit={handleSubmit(onSubmit)} noValidate aria-busy={mutation.isPending}>
            <fieldset disabled={mutation.isPending} className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Name" htmlFor="pkg-name" required error={errors.name?.message}>
                  <Input id="pkg-name" {...register('name')} placeholder="e.g. Career Accelerator" />
                </FormField>
                <FormField
                  label="Slug"
                  htmlFor="pkg-slug"
                  required
                  error={errors.slug?.message}
                  hint={isEditing ? 'Keep the existing slug so saved links keep working.' : 'Generated from the name.'}
                >
                  <Input id="pkg-slug" {...register('slug')} placeholder="career-accelerator" />
                </FormField>
              </div>

              <FormField label="Thumbnail" htmlFor="pkg-thumbnail" hint="Shown on package cards, the package page and shared links.">
                <ThumbnailField
                  noun="package"
                  value={thumbnail.key}
                  preview={thumbnail.url}
                  onChange={(key, url) => setThumbnail({ key, url })}
                  onBusy={setUploading}
                />
              </FormField>

              <FormField label="Description" htmlFor="pkg-description" required error={errors.description?.message}>
                <Controller
                  control={control}
                  name="description"
                  render={({ field }) => (
                    <RichTextEditor id="pkg-description" value={field.value} onChange={field.onChange} invalid={Boolean(errors.description)} placeholder="What is included and who is it for?" />
                  )}
                />
              </FormField>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <FormField label="Price (USD)" htmlFor="pkg-price" required error={errors.price?.message}>
                  <Input id="pkg-price" type="number" min="0" step="0.01" {...register('price', { valueAsNumber: true })} />
                </FormField>
                <FormField
                  label="Commission (%)"
                  htmlFor="pkg-commission"
                  required
                  error={errors.commissionPercent?.message}
                  hint="Set per package (0–100)."
                >
                  <Input
                    id="pkg-commission"
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    {...register('commissionPercent', { valueAsNumber: true })}
                  />
                </FormField>
                <FormField
                  label="Team commission (%)"
                  htmlFor="pkg-team-commission"
                  error={errors.teamCommissionPercent?.message}
                  hint={teamCommissionEnabled ? 'Paid to upline team (0–100).' : 'Enable team commission to set a rate.'}
                >
                  <Input
                    id="pkg-team-commission"
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    disabled={!teamCommissionEnabled}
                    {...register('teamCommissionPercent', { valueAsNumber: true })}
                  />
                </FormField>
                <FormField label="Sort order" htmlFor="pkg-sort-order" error={errors.sortOrder?.message}>
                  <Input
                    id="pkg-sort-order"
                    type="number"
                    min="0"
                    step="1"
                    {...register('sortOrder', { valueAsNumber: true })}
                  />
                </FormField>
              </div>

              <InfoNote>
                Commission is dynamic for this package: affiliates earn the percentage saved here on each referred
                purchase. The team commission is the extra percentage shared with the upline team. Changing either
                later does not alter commissions already recorded.
              </InfoNote>

              <FormField
                label="Courses"
                required
                error={errors.courseIds?.message}
                hint="Choose the courses included in this bundle."
              >
                {areCoursesLoading ? (
                  <div className="grid gap-2 sm:grid-cols-2" aria-busy="true">
                    {Array.from({ length: 6 }).map((_, index) => (
                      <Skeleton key={index} className="h-8 w-full" />
                    ))}
                  </div>
                ) : areCoursesError ? (
                  <ErrorState
                    message={coursesError instanceof Error ? coursesError.message : 'We could not load courses.'}
                    onRetry={() => void refetchCourses()}
                  />
                ) : (
                  <div className="grid max-h-72 gap-2 overflow-y-auto rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                    {(courses ?? []).map((course) => (
                      <Checkbox
                        key={course.id}
                        label={`${course.title} · ${course.category}`}
                        value={course.id}
                        {...register('courseIds')}
                      />
                    ))}
                    {(courses ?? []).length === 0 && (
                      <p className="text-sm text-slate-500 dark:text-slate-400">No courses are available yet.</p>
                    )}
                  </div>
                )}
              </FormField>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Status" htmlFor="pkg-status" error={errors.status?.message}>
                  <Select id="pkg-status" {...register('status')}>
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </Select>
                </FormField>
                <div className="flex flex-col justify-end gap-2 pb-2">
                  <Checkbox label="Feature this package on the public site" {...register('featured')} />
                  <Checkbox label="Enable network marketing for this package" {...register('networkMarketing')} />
                  <Checkbox label="Enable team commission" {...register('teamCommissionEnabled')} />
                </div>
              </div>

              <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-5 dark:border-slate-800">
                <Button type="submit" loading={mutation.isPending} disabled={uploading}>
                  <Save className="h-4 w-4" /> {isEditing ? 'Save changes' : 'Create package'}
                </Button>
                <Link to="/admin/packages" className={buttonClasses('ghost', 'md')}>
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
