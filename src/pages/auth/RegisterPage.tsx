import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowRight, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardBody } from '@/components/ui/Card';
import { FormField, Input } from '@/components/ui/FormField';
import { InfoNote } from '@/components/ui/Misc';
import { useCaptcha } from '@/components/Recaptcha';
import { useAuth } from '@/hooks/useAuth';
import { errorMessage } from '@/services/errors';
import { getRefCookie } from '@/utils/referral';
import { notify } from '@/utils/toast';

const registerSchema = z
  .object({
    name: z.string().trim().min(2, 'Please enter your name (at least 2 characters).'),
    email: z.string().trim().email('Enter a valid email address.'),
    password: z.string().min(8, 'Use at least 8 characters.'),
    confirmPassword: z.string().min(1, 'Please confirm your password.'),
  })
  .refine((values) => values.password === values.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

type RegisterValues = z.infer<typeof registerSchema>;

export default function RegisterPage() {
  const { register: registerUser } = useAuth();
  const navigate = useNavigate();
  const refCode = getRefCookie();
  const captcha = useCaptcha();

  const {
    register,
    handleSubmit,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: '', password: '', confirmPassword: '' },
  });

  // Drop an earlier "please complete the captcha" message once it has been done.
  useEffect(() => {
    if (captcha.token) clearErrors('root');
  }, [captcha.token, clearErrors]);

  const onSubmit = async (values: RegisterValues) => {
    if (captcha.missing) {
      setError('root', { message: 'Please complete the captcha.' });
      return;
    }
    try {
      await registerUser({
        name: values.name,
        email: values.email,
        password: values.password,
        captchaToken: captcha.token || undefined,
      });
      notify.success('Your account is ready. Welcome to SkillsTree!');
      navigate('/dashboard', { replace: true });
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
            <UserPlus className="h-5 w-5" aria-hidden="true" />
          </span>
          <h1 className="mt-5 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Create your account</h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Start learning today and keep all your courses in one place.
          </p>

          {refCode && (
            <div className="mt-5">
              <InfoNote tone="success">
                Referred by <strong>{refCode}</strong> — we will remember it for your first checkout.
              </InfoNote>
            </div>
          )}

          <form className="mt-6 space-y-5" onSubmit={handleSubmit(onSubmit)} noValidate>
            <FormField label="Full name" htmlFor="register-name" required error={errors.name?.message}>
              <Input id="register-name" autoComplete="name" placeholder="Alex Morgan" {...register('name')} />
            </FormField>
            <FormField label="Email address" htmlFor="register-email" required error={errors.email?.message}>
              <Input id="register-email" type="email" autoComplete="email" placeholder="you@example.com" {...register('email')} />
            </FormField>
            <FormField
              label="Password"
              htmlFor="register-password"
              required
              hint="At least 8 characters."
              error={errors.password?.message}
            >
              <Input id="register-password" type="password" autoComplete="new-password" placeholder="Create a password" {...register('password')} />
            </FormField>
            <FormField label="Confirm password" htmlFor="register-confirm" required error={errors.confirmPassword?.message}>
              <Input id="register-confirm" type="password" autoComplete="new-password" placeholder="Repeat your password" {...register('confirmPassword')} />
            </FormField>

            {captcha.widget}

            {errors.root?.message && (
              <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
                {errors.root.message}
              </p>
            )}

            <Button type="submit" fullWidth loading={isSubmitting}>
              Create account <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-500 dark:text-slate-400">
            Already have an account?{' '}
            <Link to="/login" className="font-medium text-brand-700 hover:underline dark:text-brand-300">Sign in</Link>
          </p>
        </CardBody>
      </Card>
    </div>
  );
}
