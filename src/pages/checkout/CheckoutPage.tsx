import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FormProvider, useForm } from 'react-hook-form';
import { ArrowLeft } from 'lucide-react';
import { z } from 'zod';
import { Reveal } from '@/components/animation/Reveal';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { FormField, Textarea } from '@/components/ui/FormField';
import { InfoNote, PageHeader } from '@/components/ui/Misc';
import { DiscountField, type AppliedDiscount } from '@/components/checkout/DiscountField';
import { checkPayment, PaymentFields, paymentShape } from '@/components/checkout/PaymentFields';
import { EmptyState, ErrorState, PageLoading } from '@/components/ui/States';
import { catalogService } from '@/services/catalogService';
import { orderService } from '@/services/orderService';
import { formatCurrency, formatDuration, titleCase } from '@/utils/format';
import { getRefCookie } from '@/utils/referral';
import { notify } from '@/utils/toast';
import { RichText } from '@/components/ui/RichText';

const checkoutSchema = z
  .object({
    ...paymentShape,
    notes: z.string().max(500, 'Please keep notes under 500 characters.'),
  })
  .superRefine(checkPayment);
type CheckoutValues = z.infer<typeof checkoutSchema>;

/** Buyers pay online, or pay outside the platform and upload the receipt for an admin to verify. */
export default function CheckoutPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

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
  const [discount, setDiscount] = useState<AppliedDiscount | null>(null);
  const form = useForm<CheckoutValues>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: {
      paymentMethod: 'gateway',
      proofUrl: '',
      paymentReference: '',
      notes: '',
    },
  });
  const { register, handleSubmit, setValue, watch, formState: { errors } } = form;
  const paymentMethod = watch('paymentMethod');
  const online = paymentMethod === 'gateway';

  // Use the first enabled method if the default one is unavailable in settings.
  useEffect(() => {
    if (methods.length && !methods.some((method) => method.type === paymentMethod)) {
      setValue('paymentMethod', methods[0].type as CheckoutValues['paymentMethod']);
    }
  }, [methods, paymentMethod, setValue]);

  const createOrder = useMutation({
    mutationFn: ({ values, packageId }: { values: CheckoutValues; packageId: string }) =>
      orderService.create({
        packageId,
        paymentMethod: values.paymentMethod,
        proofUrl: values.proofUrl,
        paymentReference: values.paymentReference.trim(),
        notes: values.notes.trim() || undefined,
        // Read the 30-day referral cookie at purchase time; never trust a query string here.
        affiliateCode: getRefCookie(),
        discountCode: discount?.code,
      }),
    onSuccess: (order) => {
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
      if (order.checkoutUrl) {
        // On to the secure payment page; it brings the buyer back when done.
        window.location.assign(order.checkoutUrl);
        return;
      }
      notify.success('Receipt submitted. Your order is waiting for approval.');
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
          description="Pay online and your courses unlock straight away, or send the payment yourself and upload the receipt."
        />
      </Reveal>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Reveal>
          <Card>
          <CardHeader title="Payment method" description="Select how you sent, or will send, the money." />
          <CardBody>
            {methods.length === 0 ? (
              <EmptyState
                title="No payment methods available"
                description="Payment options are currently being configured. Please try again later."
                action={<Button variant="outline" size="sm" onClick={() => void settingsQuery.refetch()}>Retry</Button>}
              />
            ) : (
              <FormProvider {...form}>
              <form
                noValidate
                onSubmit={handleSubmit((values) => createOrder.mutate({ values, packageId: pkg.id }))}
                className="space-y-6"
              >
                <DiscountField
                  packageId={pkg.id}
                  price={pkg.price}
                  currency={pkg.currency}
                  applied={discount}
                  onApplied={setDiscount}
                />

                <PaymentFields methods={methods} price={discount?.total ?? pkg.price} currency={pkg.currency} />

                <FormField label="Notes (optional)" htmlFor="order-notes" error={errors.notes?.message}>
                  <Textarea
                    id="order-notes"
                    placeholder="Anything we should know about this order?"
                    aria-invalid={Boolean(errors.notes)}
                    {...register('notes')}
                  />
                </FormField>

                <Button type="submit" size="lg" fullWidth loading={createOrder.isPending}>
                  {online ? 'Pay' : 'Submit receipt for'} {formatCurrency(discount?.total ?? pkg.price, pkg.currency)}{online ? ' online' : ''}
                </Button>
              </form>
              </FormProvider>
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
              <RichText html={pkg.description} className="text-sm text-slate-600 dark:text-slate-300" />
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
              {discount && (
                <dl className="space-y-1 border-t border-slate-100 pt-4 text-sm dark:border-slate-800">
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-slate-600 dark:text-slate-300">Package price</dt>
                    <dd className="text-slate-900 dark:text-white">{formatCurrency(pkg.price, pkg.currency)}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 text-emerald-700 dark:text-emerald-400">
                    <dt>Discount ({discount.code})</dt>
                    <dd>− {formatCurrency(discount.amount, pkg.currency)}</dd>
                  </div>
                </dl>
              )}
              <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                <span className="text-sm font-medium text-slate-600 dark:text-slate-300">Total</span>
                <span className="text-xl font-bold text-slate-900 dark:text-white">
                  {formatCurrency(discount?.total ?? pkg.price, pkg.currency)}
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
