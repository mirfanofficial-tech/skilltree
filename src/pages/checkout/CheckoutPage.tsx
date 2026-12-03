import { useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, CreditCard, Landmark, ShieldAlert, Smartphone } from 'lucide-react';
import { z } from 'zod';
import { Reveal } from '@/components/animation/Reveal';
import { SlideFade } from '@/components/animation/SlideFade';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { FileUpload } from '@/components/ui/FileUpload';
import { FormField, Input, Textarea } from '@/components/ui/FormField';
import { InfoNote, PageHeader } from '@/components/ui/Misc';
import { EmptyState, ErrorState, PageLoading } from '@/components/ui/States';
import { catalogService } from '@/services/catalogService';
import { orderService } from '@/services/orderService';
import { formatCurrency, formatDuration, titleCase } from '@/utils/format';
import { isManualPaymentMethod } from '@/utils/payment';
import { getRefCookie } from '@/utils/referral';
import { notify } from '@/utils/toast';

const MANUAL_METHOD_COPY = {
  jazzcash: {
    instructions:
      'Send the amount to our JazzCash wallet, then enter the transaction ID (TID) from your confirmation SMS and upload a screenshot.',
    referenceLabel: 'Transaction ID (TID)',
    referencePlaceholder: 'e.g. 1234567890',
    proofLabel: 'Payment screenshot',
  },
  easypaisa: {
    instructions:
      'Send the amount to our EasyPaisa wallet, then enter the transaction ID (TID) from your confirmation SMS and upload a screenshot.',
    referenceLabel: 'Transaction ID (TID)',
    referencePlaceholder: 'e.g. 1234567890',
    proofLabel: 'Payment screenshot',
  },
  bank_transfer: {
    instructions:
      'Transfer the amount to our bank account, then enter the transfer reference and upload the deposit slip or screenshot.',
    referenceLabel: 'Payment reference',
    referencePlaceholder: 'e.g. TRX-48291',
    proofLabel: 'Payment proof',
  },
} as const;

const checkoutSchema = z
  .object({
    paymentMethod: z.enum(['gateway', 'jazzcash', 'easypaisa', 'bank_transfer']),
    cardNumber: z.string(),
    expiry: z.string(),
    cvc: z.string(),
    proofUrl: z.string(),
    paymentReference: z.string(),
    notes: z.string().max(500, 'Please keep notes under 500 characters.'),
  })
  .superRefine((values, ctx) => {
    if (values.paymentMethod === 'gateway') {
      const digits = values.cardNumber.replace(/\s/g, '');
      if (!/^\d{13,19}$/.test(digits)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['cardNumber'],
          message: 'Enter a demo card number with 13–19 digits.',
        });
      }
      if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(values.expiry.trim())) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['expiry'],
          message: 'Use MM/YY format.',
        });
      }
      if (!/^\d{3,4}$/.test(values.cvc.trim())) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['cvc'],
          message: 'Enter the 3 or 4 digit security code.',
        });
      }
    } else {
      if (!values.proofUrl) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['proofUrl'],
          message: 'Attach an image of your payment proof.',
        });
      }
      if (!values.paymentReference.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['paymentReference'],
          message: 'Enter the transaction ID or payment reference.',
        });
      }
    }
  });
type CheckoutValues = z.infer<typeof checkoutSchema>;

/** Package purchase flow with demo card validation and manual payment proof upload. */
export default function CheckoutPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const reduced = useReducedMotion();

  const packageQuery = useQuery({
    queryKey: ['package', 'checkout', slug],
    queryFn: () => catalogService.packageBySlug(slug),
    enabled: Boolean(slug),
  });
  const settingsQuery = useQuery({
    queryKey: ['settings', 'public'],
    queryFn: catalogService.publicSettings,
  });

  const methods = settingsQuery.data?.paymentMethods ?? [];
  const {
    register,
    control,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<CheckoutValues>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: {
      paymentMethod: 'gateway',
      cardNumber: '',
      expiry: '',
      cvc: '',
      proofUrl: '',
      paymentReference: '',
      notes: '',
    },
  });
  const paymentMethod = watch('paymentMethod');
  const manualCopy = paymentMethod === 'gateway' ? null : MANUAL_METHOD_COPY[paymentMethod];
  const selectedMethod = methods.find((method) => method.type === paymentMethod);
  const destination = selectedMethod
    ? [
        selectedMethod.bankName ? { label: 'Bank', value: selectedMethod.bankName } : null,
        selectedMethod.accountName ? { label: 'Account title', value: selectedMethod.accountName } : null,
        selectedMethod.accountNumber ? { label: 'Account number', value: selectedMethod.accountNumber } : null,
      ].filter((item): item is { label: string; value: string } => item !== null)
    : [];

  // Use the first enabled method if the default one is unavailable in settings.
  useEffect(() => {
    if (methods.length && !methods.some((method) => method.type === paymentMethod)) {
      setValue('paymentMethod', methods[0].type, { shouldValidate: true });
    }
  }, [methods, paymentMethod, setValue]);

  const createOrder = useMutation({
    mutationFn: ({ values, packageId }: { values: CheckoutValues; packageId: string }) =>
      orderService.create({
        packageId,
        paymentMethod: values.paymentMethod,
        proofUrl: isManualPaymentMethod(values.paymentMethod) ? values.proofUrl : undefined,
        paymentReference: isManualPaymentMethod(values.paymentMethod)
          ? values.paymentReference.trim()
          : undefined,
        notes: values.notes.trim() || undefined,
        // Read the 30-day referral cookie at purchase time; never trust a query string here.
        affiliateCode: getRefCookie(),
      }),
    onSuccess: (order) => {
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
      notify.success('Your order has been placed.');
      navigate(`/checkout/success/${order.id}`);
    },
    onError: (error: Error) => notify.error(error.message || 'Could not place your order.'),
  });

  if (packageQuery.isLoading || settingsQuery.isLoading) {
    return <PageLoading label="Preparing checkout…" />;
  }
  if (packageQuery.isError) {
    return (
      <ErrorState
        message={packageQuery.error.message || 'We could not load this package.'}
        onRetry={() => void packageQuery.refetch()}
      />
    );
  }
  if (settingsQuery.isError) {
    return (
      <ErrorState
        message={settingsQuery.error.message || 'We could not load payment options.'}
        onRetry={() => void settingsQuery.refetch()}
      />
    );
  }
  if (!packageQuery.data) {
    return (
      <EmptyState
        title="Package not found"
        description="This package does not exist or is no longer published."
        action={<Link to="/packages"><Button>Browse packages</Button></Link>}
      />
    );
  }

  const pkg = packageQuery.data;
  if (pkg.status !== 'active') {
    return (
      <EmptyState
        title="Package unavailable"
        description="This package is no longer available for purchase."
        action={<Link to="/packages"><Button>Browse packages</Button></Link>}
      />
    );
  }

  return (
    <div className="space-y-6">
      <Link
        to={`/packages/${pkg.slug}`}
        className="inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-brand-600 dark:text-slate-400 dark:hover:text-brand-300"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to package
      </Link>

      <Reveal>
        <PageHeader
          eyebrow="Secure checkout"
          title={`Checkout: ${pkg.name}`}
          description="Choose a payment method to unlock all courses in this package."
        />
      </Reveal>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Reveal>
          <Card>
          <CardHeader title="Payment method" description="Select how you would like to pay." />
          <CardBody>
            {methods.length === 0 ? (
              <EmptyState
                title="No payment methods available"
                description="Payment options are currently being configured. Please try again later."
                action={<Button variant="outline" size="sm" onClick={() => void settingsQuery.refetch()}>Retry</Button>}
              />
            ) : (
              <form
                noValidate
                onSubmit={handleSubmit((values) => createOrder.mutate({ values, packageId: pkg.id }))}
                className="space-y-6"
              >
                <fieldset className="space-y-3">
                  <legend className="sr-only">Payment method</legend>
                  {methods.map((method) => (
                    <motion.label
                      key={method.id}
                      className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-[background-color,border-color,transform] ${
                        paymentMethod === method.type
                          ? 'border-brand-500 bg-brand-50/60 dark:border-brand-600 dark:bg-brand-950/30'
                          : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40'
                      }`}
                      animate={{ scale: paymentMethod === method.type && !reduced ? 1.01 : 1 }}
                      whileHover={reduced ? undefined : { scale: 1.01 }}
                      transition={{ duration: reduced ? 0 : 0.2, ease: 'easeOut' }}
                    >
                      <input
                        type="radio"
                        value={method.type}
                        {...register('paymentMethod')}
                        className="mt-0.5 h-4 w-4 accent-brand-600"
                      />
                      <span className="min-w-0">
                        <span className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                          {method.type === 'gateway' ? (
                            <CreditCard className="h-4 w-4 text-brand-500" aria-hidden="true" />
                          ) : method.type === 'bank_transfer' ? (
                            <Landmark className="h-4 w-4 text-brand-500" aria-hidden="true" />
                          ) : (
                            <Smartphone className="h-4 w-4 text-brand-500" aria-hidden="true" />
                          )}
                          {method.name}
                        </span>
                        {method.description && (
                          <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
                            {method.description}
                          </span>
                        )}
                      </span>
                    </motion.label>
                  ))}
                </fieldset>

                <AnimatePresence mode="wait" initial={false}>
                  <SlideFade key={paymentMethod}>
                    {paymentMethod === 'gateway' ? (
                      <div className="space-y-4">
                        <InfoNote tone="warning">
                      <ShieldAlert className="mr-1 inline h-4 w-4" aria-hidden="true" />
                      Demo checkout only — do not enter real card details. Card data is validated in your browser
                      and is never stored or sent to the server.
                    </InfoNote>
                    <FormField label="Demo card number" htmlFor="card-number" required error={errors.cardNumber?.message}>
                      <Input
                        id="card-number"
                        inputMode="numeric"
                        autoComplete="off"
                        placeholder="4242 4242 4242 4242"
                        aria-invalid={Boolean(errors.cardNumber)}
                        {...register('cardNumber')}
                      />
                    </FormField>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <FormField label="Expiry" htmlFor="card-expiry" required error={errors.expiry?.message} hint="MM/YY">
                        <Input
                          id="card-expiry"
                          inputMode="numeric"
                          autoComplete="off"
                          placeholder="12/30"
                          aria-invalid={Boolean(errors.expiry)}
                          {...register('expiry')}
                        />
                      </FormField>
                      <FormField label="Security code" htmlFor="card-cvc" required error={errors.cvc?.message}>
                        <Input
                          id="card-cvc"
                          inputMode="numeric"
                          autoComplete="off"
                          placeholder="123"
                          aria-invalid={Boolean(errors.cvc)}
                          {...register('cvc')}
                        />
                      </FormField>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {destination.length > 0 && (
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/50">
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                          Send payment to
                        </p>
                        <dl className="mt-2 space-y-1 text-sm">
                          {destination.map((item) => (
                            <div key={item.label} className="flex items-center justify-between gap-3">
                              <dt className="text-slate-500 dark:text-slate-400">{item.label}</dt>
                              <dd className="font-medium text-slate-900 dark:text-white">{item.value}</dd>
                            </div>
                          ))}
                          <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-1 dark:border-slate-700">
                            <dt className="text-slate-500 dark:text-slate-400">Amount</dt>
                            <dd className="font-semibold text-slate-900 dark:text-white">
                              {formatCurrency(pkg.price, pkg.currency)}
                            </dd>
                          </div>
                        </dl>
                      </div>
                    )}
                    <InfoNote tone="info">
                      {manualCopy?.instructions} Your order stays pending until an admin verifies the payment.
                    </InfoNote>
                    <FormField
                      label={manualCopy?.referenceLabel ?? 'Payment reference'}
                      htmlFor="payment-reference"
                      required
                      error={errors.paymentReference?.message}
                    >
                      <Input
                        id="payment-reference"
                        placeholder={manualCopy?.referencePlaceholder ?? 'e.g. TRX-48291'}
                        aria-invalid={Boolean(errors.paymentReference)}
                        {...register('paymentReference')}
                      />
                    </FormField>
                    <FormField
                      label={manualCopy?.proofLabel ?? 'Payment proof'}
                      required
                      error={errors.proofUrl?.message}
                    >
                      <Controller
                        control={control}
                        name="proofUrl"
                        render={({ field }) => (
                          <FileUpload
                            value={field.value}
                            onChange={field.onChange}
                            error={errors.proofUrl?.message}
                          />
                        )}
                      />
                    </FormField>
                  </div>
                    )}
                  </SlideFade>
                </AnimatePresence>

                <FormField label="Notes (optional)" htmlFor="order-notes" error={errors.notes?.message}>
                  <Textarea
                    id="order-notes"
                    placeholder="Anything we should know about this order?"
                    aria-invalid={Boolean(errors.notes)}
                    {...register('notes')}
                  />
                </FormField>

                <Button type="submit" size="lg" fullWidth loading={createOrder.isPending}>
                  Pay {formatCurrency(pkg.price, pkg.currency)}
                </Button>
              </form>
            )}
          </CardBody>
          </Card>
        </Reveal>

        <Reveal delay={0.06}>
          <div className="space-y-6">
          <Card>
            <CardHeader title="Order summary" />
            <CardBody className="space-y-4">
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white">{pkg.name}</h3>
              <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">{pkg.description}</p>
              <ul className="space-y-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
                {pkg.courses.length === 0 ? (
                  <li className="text-sm text-slate-500 dark:text-slate-400">Course list coming soon.</li>
                ) : (
                  pkg.courses.map((course) => (
                    <li key={course.id} className="flex items-start justify-between gap-3 text-sm">
                      <span className="text-slate-700 dark:text-slate-200">{course.title}</span>
                      <span className="shrink-0 text-xs text-slate-500 dark:text-slate-400">
                        {formatDuration(course.lessons.reduce((sum, lesson) => sum + lesson.durationSeconds, 0))}
                      </span>
                    </li>
                  ))
                )}
              </ul>
              <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                <span className="text-sm font-medium text-slate-600 dark:text-slate-300">Total</span>
                <span className="text-xl font-bold text-slate-900 dark:text-white">
                  {formatCurrency(pkg.price, pkg.currency)}
                </span>
              </div>
              <Badge variant="brand">{titleCase(pkg.status)} package</Badge>
            </CardBody>
          </Card>

          <InfoNote tone="info">
            Affiliates earn {pkg.commissionPercent}% commission on purchases made through their referral link.
            This is informational only and does not change the price you pay.
          </InfoNote>
          </div>
        </Reveal>
      </div>
    </div>
  );
}
