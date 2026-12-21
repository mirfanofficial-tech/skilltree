import { useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowRight, LogIn } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardBody } from '@/components/ui/Card';
import { FormField, Input } from '@/components/ui/FormField';
import { InfoNote } from '@/components/ui/Misc';
import { useCaptcha } from '@/components/Recaptcha';
import { useAuth } from '@/hooks/useAuth';
import { errorMessage } from '@/services/errors';
import { getRefCookie } from '@/utils/referral';
import { notify } from '@/utils/toast';

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  password: z.string().min(1, 'Enter your password.'),
});

type LoginValues = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const refCode = getRefCookie();
  const captcha = useCaptcha();
  const from = (location.state as { from?: string } | null)?.from || '/dashboard';

  const {
    register,
    handleSubmit,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  // Drop an earlier "please complete the captcha" message once it has been done.
  useEffect(() => {
    if (captcha.token) clearErrors('root');
  }, [captcha.token, clearErrors]);

  const onSubmit = async (values: LoginValues) => {
    if (captcha.missing) {
      setError('root', { message: 'Please complete the captcha.' });
      return;
    }
    try {
      await login(values.email, values.password, captcha.token || undefined);
      notify.success('Welcome back!');
      navigate(from, { replace: true });
    } catch (error) {
      const message = errorMessage(error);
      setError('root', { message });
      notify.error(message);
      captcha.reset();
    }
  };

  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4 py-12 sm:px-6">
      <Card className="w-full max-w-md">
        <CardBody className="p-6 sm:p-8">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-950 dark:text-brand-300">
            <LogIn className="h-5 w-5" aria-hidden="true" />
          </span>
          <h1 className="mt-5 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Welcome back</h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Sign in to continue your learning or manage your referrals.
          </p>

          {refCode && (
            <div className="mt-5">
              <InfoNote tone="success">
                You were referred by <strong>{refCode}</strong>. The code will be applied when you check out.
              </InfoNote>
            </div>
          )}

          <form className="mt-6 space-y-5" onSubmit={handleSubmit(onSubmit)} noValidate>
            <FormField label="Email address" htmlFor="login-email" required error={errors.email?.message}>
              <Input
                id="login-email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                {...register('email')}
              />
            </FormField>
            <div>
              <FormField label="Password" htmlFor="login-password" required error={errors.password?.message}>
                <Input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="Your password"
                  {...register('password')}
                />
              </FormField>
              <p className="mt-1.5 text-right text-xs">
                <Link to="/forgot-password" className="text-brand-700 hover:underline dark:text-brand-300">
                  Forgot your password?
                </Link>
              </p>
            </div>

            {captcha.widget}

            {errors.root?.message && (
              <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
                {errors.root.message}
              </p>
            )}

            <Button type="submit" fullWidth loading={isSubmitting}>
              Sign in <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </form>

          {/* Server builds turn this off: their accounts do not use the default password. */}
          {import.meta.env.VITE_SHOW_DEMO_LOGIN !== 'false' && (
            <div className="mt-6">
              <InfoNote>
                <strong>Demo account:</strong> student@skilltree.com / password123
              </InfoNote>
            </div>
          )}

          <p className="mt-6 text-center text-sm text-slate-500 dark:text-slate-400">
            New to SkillsTree?{' '}
            <Link to="/register" className="font-medium text-brand-700 hover:underline dark:text-brand-300">
              Create an account
            </Link>
          </p>
        </CardBody>
      </Card>
    </div>
  );
}
