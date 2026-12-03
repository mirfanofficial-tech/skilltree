import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowLeft, CheckCircle2, MailQuestion } from 'lucide-react';
import { buttonClasses } from '@/components/ui/Button';
import { Button } from '@/components/ui/Button';
import { Card, CardBody } from '@/components/ui/Card';
import { FormField, Input } from '@/components/ui/FormField';
import { authService } from '@/services/authService';
import { errorMessage } from '@/services/errors';
import { notify } from '@/utils/toast';

const forgotSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
});

type ForgotValues = z.infer<typeof forgotSchema>;

export default function ForgotPasswordPage() {
  const [sentTo, setSentTo] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ForgotValues>({
    resolver: zodResolver(forgotSchema),
    defaultValues: { email: '' },
  });

  const onSubmit = async (values: ForgotValues) => {
    try {
      const response = await authService.forgotPassword(values.email);
      notify.success(response.message || 'If that email exists, a reset link is on its way.');
      setSentTo(values.email);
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
          {sentTo ? (
            <div className="text-center">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-300">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </span>
              <h1 className="mt-5 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Check your inbox</h1>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                If an account exists for <strong>{sentTo}</strong>, a password reset link is on its way. The link expires
                after a short time for your security.
              </p>
              <div className="mt-7 grid gap-2">
                <Link to="/login" className={buttonClasses('primary', 'md')}>Back to login</Link>
                <Button
                  variant="outline"
                  onClick={() => {
                    setSentTo(null);
                    reset();
                  }}
                >
                  Use a different email
                </Button>
              </div>
            </div>
          ) : (
            <>
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-950 dark:text-brand-300">
                <MailQuestion className="h-5 w-5" aria-hidden="true" />
              </span>
              <h1 className="mt-5 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Forgot your password?</h1>
              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                Enter your email and we will send you a link to reset it.
              </p>

              <form className="mt-6 space-y-5" onSubmit={handleSubmit(onSubmit)} noValidate>
                <FormField label="Email address" htmlFor="forgot-email" required error={errors.email?.message}>
                  <Input id="forgot-email" type="email" autoComplete="email" placeholder="you@example.com" {...register('email')} />
                </FormField>

                {errors.root?.message && (
                  <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
                    {errors.root.message}
                  </p>
                )}

                <Button type="submit" fullWidth loading={isSubmitting}>
                  Send reset link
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
