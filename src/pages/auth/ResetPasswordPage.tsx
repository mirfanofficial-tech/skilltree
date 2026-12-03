import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowLeft, CheckCircle2, KeyRound } from 'lucide-react';
import { buttonClasses } from '@/components/ui/Button';
import { Button } from '@/components/ui/Button';
import { Card, CardBody } from '@/components/ui/Card';
import { FormField, Input } from '@/components/ui/FormField';
import { InfoNote } from '@/components/ui/Misc';
import { authService } from '@/services/authService';
import { errorMessage } from '@/services/errors';
import { notify } from '@/utils/toast';

const resetSchema = z
  .object({
    email: z.string().trim().email('Enter a valid email address.'),
    password: z.string().min(8, 'Use at least 8 characters.'),
    confirmPassword: z.string().min(1, 'Please confirm your password.'),
  })
  .refine((values) => values.password === values.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

type ResetValues = z.infer<typeof resetSchema>;

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const emailFromLink = searchParams.get('email') ?? '';
  const token = searchParams.get('token') ?? undefined;
  const [done, setDone] = useState(false);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ResetValues>({
    resolver: zodResolver(resetSchema),
    defaultValues: { email: emailFromLink, password: '', confirmPassword: '' },
  });

  const onSubmit = async (values: ResetValues) => {
    try {
      const response = await authService.resetPassword({
        email: values.email,
        token,
        password: values.password,
      });
      notify.success(response.message || 'Your password has been reset.');
      setDone(true);
    } catch (error) {
      const message = errorMessage(error);
      setError('root', { message });
      notify.error(message);
    }
  };

  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4 py-12 sm:px-6">
      <Card className="w-full max-w-md">
        <CardBody className="p-6 sm:p-8">
          {done ? (
            <div className="text-center">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-300">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </span>
              <h1 className="mt-5 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Password updated</h1>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                You can now sign in with your new password.
              </p>
              <Link to="/login" className={buttonClasses('primary', 'md', 'mt-7 w-full')}>
                Go to login
              </Link>
            </div>
          ) : (
            <>
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-950 dark:text-brand-300">
                <KeyRound className="h-5 w-5" aria-hidden="true" />
              </span>
              <h1 className="mt-5 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Choose a new password</h1>
              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                Use at least 8 characters and confirm it below.
              </p>

              {!token && (
                <div className="mt-5">
                  <InfoNote tone="warning">
                    This link does not include a reset token. You can still try, or{' '}
                    <Link to="/forgot-password" className="font-semibold underline">request a new link</Link>.
                  </InfoNote>
                </div>
              )}

              <form className="mt-6 space-y-5" onSubmit={handleSubmit(onSubmit)} noValidate>
                <FormField label="Email address" htmlFor="reset-email" required error={errors.email?.message}>
                  <Input id="reset-email" type="email" autoComplete="email" placeholder="you@example.com" {...register('email')} />
                </FormField>
                <FormField label="New password" htmlFor="reset-password" required error={errors.password?.message}>
                  <Input id="reset-password" type="password" autoComplete="new-password" placeholder="New password" {...register('password')} />
                </FormField>
                <FormField label="Confirm new password" htmlFor="reset-confirm" required error={errors.confirmPassword?.message}>
                  <Input id="reset-confirm" type="password" autoComplete="new-password" placeholder="Repeat new password" {...register('confirmPassword')} />
                </FormField>

                {errors.root?.message && (
                  <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
                    {errors.root.message}
                  </p>
                )}

                <Button type="submit" fullWidth loading={isSubmitting}>
                  Reset password
                </Button>
              </form>

              <p className="mt-6 text-center text-sm">
                <Link to="/login" className="inline-flex items-center gap-1 font-medium text-brand-700 hover:underline dark:text-brand-300">
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Back to login
                </Link>
              </p>
            </>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
