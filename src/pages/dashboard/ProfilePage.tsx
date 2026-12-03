import { useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BadgeCheck, BadgeDollarSign, KeyRound, MailWarning, ShieldCheck } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { FormField, Input } from '@/components/ui/FormField';
import { InfoNote, PageHeader } from '@/components/ui/Misc';
import { PageLoading } from '@/components/ui/States';
import { Tabs, type TabItem } from '@/components/ui/Tabs';
import { KycPanel } from '@/components/profile/KycPanel';
import { kycService } from '@/services/kycService';
import { useAuth } from '@/hooks/useAuth';
import { userService } from '@/services/userService';
import { formatDate, initials, titleCase } from '@/utils/format';
import { notify } from '@/utils/toast';

const profileSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your full name.'),
  avatarUrl: z
    .union([z.string().trim().url('Enter a valid image URL.'), z.literal('')])
    .optional(),
});
type ProfileValues = z.infer<typeof profileSchema>;

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password.'),
    newPassword: z.string().min(8, 'New password must be at least 8 characters.'),
    confirmPassword: z.string().min(1, 'Confirm your new password.'),
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    path: ['confirmPassword'],
    message: 'The passwords do not match.',
  });
type PasswordValues = z.infer<typeof passwordSchema>;

type ProfileTab = 'general' | 'kyc';
const PROFILE_TABS: TabItem<ProfileTab>[] = [
  { id: 'general', label: 'General Setting' },
  { id: 'kyc', label: 'KYC' },
];

/** Account details, profile/password forms and identity verification. */
export default function ProfilePage() {
  const { user, refreshUser } = useAuth();
  const queryClient = useQueryClient();
  const isAffiliate = Boolean(user?.roles.includes('affiliate'));
  const [searchParams, setSearchParams] = useSearchParams();
  const tab: ProfileTab = searchParams.get('tab') === 'kyc' ? 'kyc' : 'general';
  const kyc = useQuery({ queryKey: ['kyc'], queryFn: kycService.mine });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: '', avatarUrl: '' },
  });

  const {
    register: registerPassword,
    handleSubmit: handlePasswordSubmit,
    reset: resetPassword,
    formState: { errors: passwordErrors },
  } = useForm<PasswordValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  useEffect(() => {
    if (user) reset({ name: user.name, avatarUrl: user.avatarUrl ?? '' });
  }, [user, reset]);

  const updateProfile = useMutation({
    mutationFn: (values: ProfileValues) =>
      userService.updateProfile({
        name: values.name,
        avatarUrl: values.avatarUrl ?? '',
      }),
    onSuccess: async () => {
      await refreshUser();
      await queryClient.invalidateQueries({ queryKey: ['affiliate'] });
      notify.success('Your profile has been updated.');
    },
    onError: (error: Error) => notify.error(error.message || 'Could not update your profile.'),
  });

  const changePassword = useMutation({
    mutationFn: (values: PasswordValues) =>
      userService.changePassword({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      }),
    onSuccess: (result) => {
      resetPassword();
      notify.success(result.message || 'Your password has been changed.');
    },
    onError: (error: Error) => notify.error(error.message || 'Could not change your password.'),
  });

  const becomeAffiliate = useMutation({
    mutationFn: userService.becomeAffiliate,
    onSuccess: async () => {
      await refreshUser();
      await queryClient.invalidateQueries({ queryKey: ['affiliate'] });
      notify.success('Your affiliate account is ready.');
    },
    onError: (error: Error) => notify.error(error.message || 'Could not start your affiliate account.'),
  });

  if (!user) return <PageLoading label="Loading your profile…" />;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Account"
        title="My profile"
        description="Keep your personal details up to date and protect your account."
        actions={
          <Link to="/dashboard/orders">
            <Button variant="outline" size="sm">
              Orders & invoices
            </Button>
          </Link>
        }
      />

      <Tabs
        tabs={PROFILE_TABS}
        value={tab}
        onChange={(next) => setSearchParams(next === 'kyc' ? { tab: 'kyc' } : {}, { replace: true })}
      />

      {tab === 'kyc' ? (
        <KycPanel />
      ) : (
        <>
      <Card>
        <CardHeader title="Account information" description="Details associated with your account." />
        <CardBody className="space-y-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            {user.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={`${user.name}'s avatar`}
                className="h-16 w-16 rounded-full object-cover ring-2 ring-brand-100 dark:ring-brand-900"
              />
            ) : (
              <span className="flex h-16 w-16 items-center justify-center rounded-full bg-brand-600 text-xl font-bold text-white">
                {initials(user.name)}
              </span>
            )}
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-2 text-lg font-semibold text-slate-900 dark:text-white">
                {user.name}
                {kyc.data?.status === 'approved' && (
                  <Badge variant="success">
                    <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" /> KYC verified
                  </Badge>
                )}
              </p>
              <p className="truncate text-sm text-slate-500 dark:text-slate-400">{user.email}</p>
            </div>
          </div>

          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Account status</dt>
              <dd className="mt-1"><StatusBadge status={user.status} /></dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Roles</dt>
              <dd className="mt-1 flex flex-wrap gap-1.5">
                {user.roles.map((role) => (
                  <Badge key={role} variant="brand">{titleCase(role)}</Badge>
                ))}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Member since</dt>
              <dd className="mt-1 text-sm font-medium text-slate-900 dark:text-white">{formatDate(user.createdAt)}</dd>
            </div>
            {user.affiliateCode && (
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Affiliate code</dt>
                <dd className="mt-1 text-sm font-semibold text-brand-600 dark:text-brand-300">{user.affiliateCode}</dd>
              </div>
            )}
          </dl>

          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
            {user.emailVerified ? (
              <Badge variant="success"><BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" /> Email verified</Badge>
            ) : (
              <>
                <Badge variant="warning"><MailWarning className="h-3.5 w-3.5" aria-hidden="true" /> Not verified</Badge>
                <Link to="/verify-email">
                  <Button size="sm" variant="outline">Verify email</Button>
                </Link>
              </>
            )}
          </div>
        </CardBody>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Edit profile" description="Change your display name or avatar." />
          <CardBody>
            <form
              noValidate
              onSubmit={handleSubmit((values) => updateProfile.mutate(values))}
              className="space-y-4"
            >
              <FormField label="Full name" htmlFor="profile-name" required error={errors.name?.message}>
                <Input
                  id="profile-name"
                  autoComplete="name"
                  aria-invalid={Boolean(errors.name)}
                  {...register('name')}
                />
              </FormField>
              <FormField
                label="Avatar URL"
                htmlFor="profile-avatar"
                error={errors.avatarUrl?.message}
                hint="Optional. Leave blank to use your initials."
              >
                <Input
                  id="profile-avatar"
                  type="url"
                  placeholder="https://example.com/avatar.jpg"
                  aria-invalid={Boolean(errors.avatarUrl)}
                  {...register('avatarUrl')}
                />
              </FormField>
              <Button type="submit" loading={updateProfile.isPending}>
                Save profile
              </Button>
            </form>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Change password" description="Use at least eight characters for a new password." />
          <CardBody>
            <form
              noValidate
              onSubmit={handlePasswordSubmit((values) => changePassword.mutate(values))}
              className="space-y-4"
            >
              <FormField
                label="Current password"
                htmlFor="current-password"
                required
                error={passwordErrors.currentPassword?.message}
              >
                <Input
                  id="current-password"
                  type="password"
                  autoComplete="current-password"
                  aria-invalid={Boolean(passwordErrors.currentPassword)}
                  {...registerPassword('currentPassword')}
                />
              </FormField>
              <FormField
                label="New password"
                htmlFor="new-password"
                required
                error={passwordErrors.newPassword?.message}
              >
                <Input
                  id="new-password"
                  type="password"
                  autoComplete="new-password"
                  aria-invalid={Boolean(passwordErrors.newPassword)}
                  {...registerPassword('newPassword')}
                />
              </FormField>
              <FormField
                label="Confirm new password"
                htmlFor="confirm-password"
                required
                error={passwordErrors.confirmPassword?.message}
              >
                <Input
                  id="confirm-password"
                  type="password"
                  autoComplete="new-password"
                  aria-invalid={Boolean(passwordErrors.confirmPassword)}
                  {...registerPassword('confirmPassword')}
                />
              </FormField>
              <Button type="submit" variant="outline" loading={changePassword.isPending}>
                <KeyRound className="h-4 w-4" aria-hidden="true" /> Update password
              </Button>
            </form>
          </CardBody>
        </Card>
      </div>

      {isAffiliate ? (
        <Card className="border-emerald-200 dark:border-emerald-900">
          <CardBody className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="rounded-xl bg-emerald-50 p-2.5 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-300">
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="font-semibold text-slate-900 dark:text-white">You are an affiliate</p>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Share your link, track referrals and request payouts from the affiliate area.
                </p>
              </div>
            </div>
            <Link to="/affiliate">
              <Button variant="secondary">Open affiliate area</Button>
            </Link>
          </CardBody>
        </Card>
      ) : (
        <Card>
          <CardHeader title="Become an affiliate" description="Earn a commission on packages bought through your link." />
          <CardBody className="space-y-4">
            <InfoNote tone="info">
              Affiliate accounts are created instantly. An admin reviews applications before payouts are enabled.
            </InfoNote>
            <Button loading={becomeAffiliate.isPending} onClick={() => becomeAffiliate.mutate()}>
              <BadgeDollarSign className="h-4 w-4" aria-hidden="true" /> Become an affiliate
            </Button>
          </CardBody>
        </Card>
      )}
        </>
      )}
    </div>
  );
}
