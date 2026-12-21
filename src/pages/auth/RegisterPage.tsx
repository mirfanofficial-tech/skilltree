import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { FormProvider, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { z } from 'zod';
import { ArrowRight, BadgeCheck, Search, UserPlus } from 'lucide-react';
import { checkPayment, PaymentFields, paymentShape } from '@/components/checkout/PaymentFields';
import { Button } from '@/components/ui/Button';
import { Card, CardBody } from '@/components/ui/Card';
import { FormField, Input } from '@/components/ui/FormField';
import { InfoNote } from '@/components/ui/Misc';
import { useCaptcha } from '@/components/Recaptcha';
import { useAuth } from '@/hooks/useAuth';
import { authService } from '@/services/authService';
import { catalogService } from '@/services/catalogService';
import { errorMessage } from '@/services/errors';
import { orderService } from '@/services/orderService';
import { formatCurrency } from '@/utils/format';
import { getRefCookie } from '@/utils/referral';
import { tokenStorage } from '@/utils/tokens';
import { notify } from '@/utils/toast';
import { plainText } from '@/utils/richText';

const registerSchema = z
  .object({
    name: z.string().trim().min(2, 'Please enter your name (at least 2 characters).'),
    email: z.string().trim().email('Enter a valid email address.'),
    phone: z.string().trim().regex(/^[0-9+\-\s]{10,16}$/, 'Enter a valid mobile number.'),
    password: z.string().min(8, 'Use at least 8 characters.'),
    confirmPassword: z.string().min(1, 'Please confirm your password.'),
    sponsorCode: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9]{0,20}$/, 'A sponsor code has only letters and numbers.'),
    packageId: z.string(),
    discountCode: z.string().trim().max(40),
    agree: z.boolean(),
    ...paymentShape,
  })
  .superRefine((values, context) => {
    if (values.password !== values.confirmPassword) {
      context.addIssue({ code: 'custom', path: ['confirmPassword'], message: 'Passwords do not match.' });
    }
    if (!values.packageId) return;
    checkPayment(values, context);
    if (!values.agree) {
      context.addIssue({ code: 'custom', path: ['agree'], message: 'Please accept the refund policy to continue.' });
    }
  });

type RegisterValues = z.infer<typeof registerSchema>;
type DiscountState =
  | { status: 'idle' }
  | { status: 'checking' }
  | { status: 'valid'; amount: number; total: number }
  | { status: 'invalid'; message: string };
type SponsorState =
  | { status: 'idle' }
  | { status: 'checking' }
  | { status: 'valid'; name: string; rank: string | null; joined: string | null }
  | { status: 'invalid' };

/** Create an account and, if you like, choose a package and send the payment receipt in the same step. */
export default function RegisterPage() {
  const { register: registerUser } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const refCode = getRefCookie();
  const captcha = useCaptcha();
  const [sponsor, setSponsor] = useState<SponsorState>({ status: 'idle' });
  const [discount, setDiscount] = useState<DiscountState>({ status: 'idle' });

  const packagesQuery = useQuery({
    queryKey: ['packages', 'register'],
    queryFn: () => catalogService.packages({ status: 'active' }),
  });
  const settingsQuery = useQuery({ queryKey: ['settings', 'public'], queryFn: catalogService.publicSettings });
  const packages = (packagesQuery.data?.items ?? []).filter((pkg) => pkg.status === 'active');
  const methods = settingsQuery.data?.paymentMethods ?? [];

  const form = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: '',
      email: '',
      phone: '',
      password: '',
      confirmPassword: '',
      sponsorCode: refCode ?? '',
      packageId: '',
      discountCode: '',
      agree: false,
      paymentMethod: 'gateway',
      proofUrl: '',
      paymentReference: '',
    },
  });
  const {
    register,
    handleSubmit,
    setError,
    clearErrors,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = form;
  const packageId = watch('packageId');
  const paymentMethod = watch('paymentMethod');
  const chosen = packages.find((pkg) => pkg.id === packageId);

  // ?pckg=<package slug or id> preselects a package once the list is in.
  const wanted = params.get('pckg');
  useEffect(() => {
    if (!wanted || !packages.length) return;
    const match = packages.find((pkg) => pkg.slug === wanted || pkg.id === wanted);
    if (match) setValue('packageId', match.id);
    // Only on first load of the list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [packages.length, wanted]);

  // Use the first enabled payment method when the default is not offered.
  useEffect(() => {
    if (methods.length && !methods.some((method) => method.type === paymentMethod)) {
      setValue('paymentMethod', methods[0].type);
    }
  }, [methods, paymentMethod, setValue]);

  useEffect(() => {
    if (captcha.token) clearErrors('root');
  }, [captcha.token, clearErrors]);

  const checkSponsor = async (code: string): Promise<boolean> => {
    const value = code.trim();
    if (!value) {
      setSponsor({ status: 'idle' });
      return true;
    }
    setSponsor({ status: 'checking' });
    try {
      const found = await authService.checkSponsor(value);
      if (found.valid) {
        setSponsor({ status: 'valid', name: found.name ?? 'Member', rank: found.rank ?? null, joined: found.joined ?? null });
        clearErrors('sponsorCode');
        return true;
      }
    } catch (error) {
      notify.error(errorMessage(error));
    }
    setSponsor({ status: 'invalid' });
    return false;
  };

  // A discount belongs to one package, so choosing another one starts again.
  useEffect(() => {
    setDiscount({ status: 'idle' });
  }, [packageId]);

  const applyDiscount = async (code: string): Promise<boolean> => {
    const value = code.trim();
    if (!value || !chosen) {
      setDiscount({ status: 'idle' });
      return true;
    }
    setDiscount({ status: 'checking' });
    try {
      const result = await orderService.checkDiscount(value, chosen.id);
      if (result.valid) {
        setDiscount({ status: 'valid', amount: result.discount ?? 0, total: result.total ?? chosen.price });
        return true;
      }
      setDiscount({ status: 'invalid', message: result.message });
    } catch (error) {
      setDiscount({ status: 'invalid', message: errorMessage(error) });
    }
    return false;
  };

  // A code remembered from a referral link is checked straight away.
  useEffect(() => {
    if (refCode) void checkSponsor(refCode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onSubmit = async (values: RegisterValues) => {
    if (captcha.missing) {
      setError('root', { message: 'Please complete the captcha.' });
      return;
    }
    const code = values.sponsorCode.trim().toUpperCase();
    if (code && sponsor.status !== 'valid' && !(await checkSponsor(code))) {
      setError('sponsorCode', { message: 'That sponsor code was not found. Check it, or leave the field empty.' });
      return;
    }
    const discountCode = values.discountCode.trim();
    if (chosen && discountCode && discount.status !== 'valid' && !(await applyDiscount(discountCode))) {
      setError('discountCode', { message: 'That discount code cannot be used. Remove it or try another.' });
      return;
    }
    const account = {
      name: values.name,
      email: values.email,
      password: values.password,
      phone: values.phone,
      sponsorCode: code || undefined,
      captchaToken: captcha.token || undefined,
    };
    try {
      if (!chosen) {
        await registerUser(account);
        notify.success('Your account is ready. Welcome to SkillsTree!');
        navigate('/dashboard', { replace: true });
        return;
      }
      // Create the account, but keep the sign-in for after the order: the page then reloads signed in.
      const created = await authService.register(account);
      tokenStorage.set(created.tokens);
      try {
        const order = await orderService.create({
          packageId: chosen.id,
          paymentMethod: values.paymentMethod,
          proofUrl: values.proofUrl,
          paymentReference: values.paymentReference.trim(),
          affiliateCode: code || getRefCookie(),
          discountCode: discountCode || undefined,
        });
        notify.success(order.checkoutUrl ? 'Account created. Taking you to the payment page…' : 'Account created. Your receipt is waiting for approval.');
        window.location.assign(order.checkoutUrl || `/checkout/success/${order.id}`);
      } catch (orderError) {
        notify.error(`Your account is ready, but the order was not placed: ${errorMessage(orderError)}`);
        window.location.assign(`/checkout/${chosen.slug}`);
      }
    } catch (error) {
      const message = errorMessage(error);
      setError('root', { message });
      notify.error(message);
      captcha.reset();
    }
  };

  const sponsorField = register('sponsorCode', {
    onChange: () => setSponsor({ status: 'idle' }),
  });

  return (
    <div className="flex min-h-[70vh] items-start justify-center px-4 py-12 sm:px-6">
      <Card className="w-full max-w-2xl">
        <CardBody className="p-6 sm:p-8">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-950 dark:text-brand-300">
            <UserPlus className="h-5 w-5" aria-hidden="true" />
          </span>
          <h1 className="mt-5 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Create your account</h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Start learning today. You can pick a package now and send your payment receipt here, or join first and choose later.
          </p>

          <FormProvider {...form}>
            <form className="mt-6 space-y-6" onSubmit={handleSubmit(onSubmit)} noValidate>
              <div className="grid gap-5 sm:grid-cols-2">
                <FormField label="Full name" htmlFor="register-name" required error={errors.name?.message}>
                  <Input id="register-name" autoComplete="name" placeholder="Alex Morgan" {...register('name')} />
                </FormField>
                <FormField label="Mobile number" htmlFor="register-phone" required error={errors.phone?.message}>
                  <Input id="register-phone" type="tel" autoComplete="tel" placeholder="03xx xxxxxxx" {...register('phone')} />
                </FormField>
                <FormField label="Email address" htmlFor="register-email" required error={errors.email?.message} className="sm:col-span-2">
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
              </div>

              <FormField
                label="Sponsor code"
                htmlFor="register-sponsor"
                error={errors.sponsorCode?.message}
                hint={refCode ? 'Filled in from the link you followed. You can change it.' : 'Optional. The code of the person who invited you.'}
              >
                <div className="flex gap-2">
                  <Input
                    id="register-sponsor"
                    autoComplete="off"
                    autoCapitalize="characters"
                    placeholder="e.g. ALEX10"
                    {...sponsorField}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    loading={sponsor.status === 'checking'}
                    onClick={() => void checkSponsor(form.getValues('sponsorCode'))}
                  >
                    <Search className="h-4 w-4" aria-hidden="true" /> Check
                  </Button>
                </div>
              </FormField>
              {sponsor.status === 'valid' && (
                <InfoNote tone="success">
                  <span className="flex flex-wrap items-center gap-x-2">
                    <BadgeCheck className="h-4 w-4" aria-hidden="true" />
                    <strong>{sponsor.name}</strong>
                    {sponsor.rank && <span>· {sponsor.rank}</span>}
                    {sponsor.joined && <span>· joined {sponsor.joined}</span>}
                  </span>
                </InfoNote>
              )}
              {sponsor.status === 'invalid' && (
                <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">
                  That sponsor code was not found. Check it, or leave the field empty.
                </p>
              )}

              <fieldset className="space-y-3">
                <legend className="text-sm font-semibold text-slate-900 dark:text-white">Choose a package</legend>
                {packagesQuery.isLoading ? (
                  <p className="text-sm text-slate-500">Loading packages…</p>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {[{ id: '', name: 'No package for now', description: 'Join free and sell products. You can buy a package any time.', courses: null as number | null }, ...packages.map((pkg) => ({ id: pkg.id, name: pkg.name, description: plainText(pkg.description), courses: pkg.courses.length }))].map((option) => (
                      <label
                        key={option.id || 'none'}
                        className={clsx(
                          'flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors',
                          packageId === option.id
                            ? 'border-brand-500 bg-brand-50/60 dark:border-brand-600 dark:bg-brand-950/30'
                            : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40',
                        )}
                      >
                        <input
                          type="radio"
                          value={option.id}
                          checked={packageId === option.id}
                          onChange={() => setValue('packageId', option.id)}
                          className="mt-0.5 h-4 w-4 accent-brand-600"
                        />
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold text-slate-900 dark:text-white">{option.name}</span>
                          <span className="mt-1 line-clamp-2 block text-xs text-slate-500 dark:text-slate-400">{option.description}</span>
                          {option.courses !== null && (
                            <span className="mt-1 block text-xs font-medium text-brand-700 dark:text-brand-300">
                              {option.courses} {option.courses === 1 ? 'course' : 'courses'}
                            </span>
                          )}
                        </span>
                      </label>
                    ))}
                  </div>
                )}
              </fieldset>

              {chosen && (
                <section className="space-y-5 rounded-2xl border border-slate-200 p-4 dark:border-slate-800 sm:p-5" aria-label="Purchase summary and payment">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Purchase summary</p>
                      <p className="mt-1 font-semibold text-slate-900 dark:text-white">{chosen.name}</p>
                    </div>
                    <p className="text-xl font-bold text-slate-900 dark:text-white">
                      {formatCurrency(discount.status === 'valid' ? discount.total : chosen.price, chosen.currency)}
                    </p>
                  </div>
                  <div>
                    <FormField label="Discount code" htmlFor="register-discount" error={errors.discountCode?.message} hint="Optional.">
                      <div className="flex gap-2">
                        <Input
                          id="register-discount"
                          autoComplete="off"
                          autoCapitalize="characters"
                          placeholder="e.g. WELCOME10"
                          {...register('discountCode', { onChange: () => setDiscount({ status: 'idle' }) })}
                        />
                        <Button
                          type="button"
                          variant="outline"
                          loading={discount.status === 'checking'}
                          onClick={() => void applyDiscount(form.getValues('discountCode'))}
                        >
                          Apply
                        </Button>
                      </div>
                    </FormField>
                    {discount.status === 'valid' && (
                      <p className="mt-2 text-sm text-emerald-700 dark:text-emerald-400">
                        Discount applied: {formatCurrency(chosen.price, chosen.currency)} − {formatCurrency(discount.amount, chosen.currency)} ={' '}
                        <strong>{formatCurrency(discount.total, chosen.currency)}</strong>
                      </p>
                    )}
                    {discount.status === 'invalid' && (
                      <p role="alert" className="mt-2 text-sm text-rose-600 dark:text-rose-400">{discount.message}</p>
                    )}
                  </div>
                  {methods.length === 0 ? (
                    <InfoNote tone="warning">Payment options are being set up. You can still create the account and pay later.</InfoNote>
                  ) : (
                    <PaymentFields
                      methods={methods}
                      price={discount.status === 'valid' ? discount.total : chosen.price}
                      currency={chosen.currency}
                    />
                  )}
                  <InfoNote tone="info">
                    Only pay to the accounts listed above. Your courses unlock once the payment is confirmed.
                  </InfoNote>
                  <div>
                    <label className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-300">
                      <input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand-600" {...register('agree')} />
                      <span>
                        I have read and agree with the{' '}
                        <Link to="/refund-policy" target="_blank" className="font-medium text-brand-700 underline dark:text-brand-300">
                          refund policy
                        </Link>
                        .
                      </span>
                    </label>
                    {errors.agree?.message && <p role="alert" className="mt-1 text-xs text-rose-600">{errors.agree.message}</p>}
                  </div>
                </section>
              )}

              {captcha.widget}

              {errors.root?.message && (
                <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
                  {errors.root.message}
                </p>
              )}

              <Button type="submit" fullWidth size="lg" loading={isSubmitting}>
                {chosen ? 'Create account and submit payment' : 'Create account'} <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </form>
          </FormProvider>

          <p className="mt-6 text-center text-sm text-slate-500 dark:text-slate-400">
            Already have an account?{' '}
            <Link to="/login" className="font-medium text-brand-700 hover:underline dark:text-brand-300">Sign in</Link>
          </p>
        </CardBody>
      </Card>
    </div>
  );
}
