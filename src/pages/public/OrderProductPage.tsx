/** Check out the cart without an account: delivery details, then pay online or send the receipt. */
import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { ArrowLeft, CheckCircle2, Copy, ShoppingCart } from 'lucide-react';
import { useCaptcha } from '@/components/Recaptcha';
import { ProductPhoto } from '@/components/shop/ProductPhoto';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { FileUpload } from '@/components/ui/FileUpload';
import { FormField, Input, Textarea } from '@/components/ui/FormField';
import { InfoNote, PageHeader } from '@/components/ui/Misc';
import { EmptyState, PageLoading } from '@/components/ui/States';
import { useCart } from '@/context/CartContext';
import { useCartItems } from '@/hooks/useCartItems';
import { catalogService } from '@/services/catalogService';
import { errorMessage } from '@/services/errors';
import { shopOrderService } from '@/services/shopOrderService';
import { RichText } from '@/components/ui/RichText';
import { formatCurrency } from '@/utils/format';
import { getRefCookie } from '@/utils/referral';
import { notify } from '@/utils/toast';

const EMPTY = { name: '', phone: '', email: '', address: '', city: '', note: '', paymentReference: '' };
type Fields = typeof EMPTY;

function validate(fields: Fields, receipt: string, online: boolean): Record<string, string> {
  const errors: Record<string, string> = {};
  if (fields.name.trim().length < 2) errors.name = 'Enter your name.';
  if (fields.phone.replace(/\D/g, '').length < 7) errors.phone = 'Enter a phone number we can reach you on.';
  if (fields.email.trim() && !/^\S+@\S+\.\S+$/.test(fields.email.trim())) errors.email = 'Check the email address.';
  if (fields.address.trim().length < 8) errors.address = 'Enter your full delivery address.';
  if (fields.city.trim().length < 2) errors.city = 'Enter your city.';
  // Paying online needs no receipt: the payment service confirms it.
  if (!online && fields.paymentReference.trim().length < 4) errors.paymentReference = 'Enter the transaction ID from your payment.';
  if (!online && !receipt) errors.receipt = 'Attach an image of your payment receipt.';
  return errors;
}

export default function OrderProductPage() {
  const queryClient = useQueryClient();
  const cart = useCart();
  const { items, gone, goods, delivery, total, isLoading: cartLoading } = useCartItems();
  const settingsQuery = useQuery({ queryKey: ['settings', 'public'], queryFn: catalogService.publicSettings });
  const captcha = useCaptcha();
  const [fields, setFields] = useState<Fields>(EMPTY);
  const [method, setMethod] = useState('');
  const [receipt, setReceipt] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const place = useMutation({
    mutationFn: shopOrderService.place,
    onSuccess: (order) => {
      cart.clear();
      void queryClient.invalidateQueries({ queryKey: ['products'] });
      // On to the secure payment page; it brings the buyer back when done.
      if (order.checkoutUrl) window.location.assign(order.checkoutUrl);
      else window.scrollTo({ top: 0 });
    },
    onError: (error) => {
      captcha.reset();
      notify.error(errorMessage(error));
      // The stock may have changed while the shopper was typing.
      void queryClient.invalidateQueries({ queryKey: ['products'] });
    },
  });

  if (cartLoading || settingsQuery.isLoading) return <PageLoading label="Preparing your order…" />;
  const settings = settingsQuery.data;

  if (place.data?.checkoutUrl) return <PageLoading label="Taking you to the payment page…" />;
  if (place.data) {
    const order = place.data;
    return (
      <div className="container-page max-w-xl py-14 text-center">
        <CheckCircle2 className="mx-auto h-14 w-14 text-brand-600" aria-hidden="true" />
        <h1 className="mt-4 font-display text-3xl font-semibold text-ink-950 dark:text-white">Order received</h1>
        <p className="mt-2 text-sm text-ink-600 dark:text-ink-300">
          We will check your payment and then send your order. Keep this number to track it:
        </p>
        <button
          type="button"
          onClick={() => void navigator.clipboard.writeText(order.number).then(() => notify.success('Order number copied.'))}
          className="mt-4 inline-flex items-center gap-2 rounded-2xl border border-ink-200 px-5 py-3 font-mono text-xl font-bold dark:border-ink-700"
        >
          {order.number} <Copy className="h-4 w-4" aria-label="Copy order number" />
        </button>
        <ul className="mt-4 space-y-0.5 text-sm text-ink-600 dark:text-ink-300">
          {order.items.map((line) => (
            <li key={line.name}>
              {line.name} × {line.quantity}
            </li>
          ))}
        </ul>
        <p className="mt-2 text-sm text-ink-600 dark:text-ink-300">
          Total: <strong>{formatCurrency(order.total, order.currency)}</strong>
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link to={`/track-order?order=${order.number}`} className={buttonClasses('primary', 'md')}>
            Track this order
          </Link>
          <Link to="/shop" className={buttonClasses('outline', 'md')}>
            Back to the shop
          </Link>
        </div>
      </div>
    );
  }

  if (!settings || items.length === 0) {
    return (
      <div className="container-page py-16">
        <EmptyState
          icon={<ShoppingCart className="h-6 w-6" aria-hidden="true" />}
          title="Your cart is empty"
          description={gone.length ? 'The products in your cart are no longer available.' : 'Add a product before you check out.'}
          action={
            <Link to="/shop" className={buttonClasses('primary', 'md')}>
              Back to the shop
            </Link>
          }
        />
      </div>
    );
  }

  const methods = settings.paymentMethods;
  const selected = methods.find((item) => item.id === method) ?? methods[0];
  const online = selected?.type === 'gateway';
  const money = (value: number) => formatCurrency(value, settings.currency);

  const set = (key: keyof Fields, value: string) => {
    setFields((current) => ({ ...current, [key]: value }));
    setErrors((current) => (current[key] ? { ...current, [key]: '' } : current));
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const found = validate(fields, receipt, online);
    setErrors(found);
    if (Object.keys(found).length) {
      notify.error('Please check the highlighted fields.');
      return;
    }
    if (captcha.missing) {
      notify.error('Please complete the captcha.');
      return;
    }
    place.mutate({
      ...fields,
      items: items.map((item) => ({ productId: item.product.id, quantity: item.quantity })),
      paymentMethod: selected.id,
      receipt: online ? undefined : receipt,
      paymentReference: online ? undefined : fields.paymentReference,
      affiliateCode: getRefCookie(),
      captchaToken: captcha.token || undefined,
    });
  };

  const input = (key: keyof Fields, label: string, extra: Record<string, unknown> = {}, required = true) => (
    <FormField label={label} htmlFor={`order-${key}`} required={required} error={errors[key]}>
      <Input id={`order-${key}`} value={fields[key]} onChange={(event) => set(key, event.target.value)} {...extra} />
    </FormField>
  );

  return (
    <div className="container-page py-10">
      <Link to="/cart" className="inline-flex items-center gap-1 text-sm font-medium text-ink-500 hover:text-brand-700">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to cart
      </Link>
      <div className="mt-4">
        <PageHeader eyebrow="Checkout" title="Place your order" description="Pay online, or pay first and upload the receipt. No account needed." />
      </div>

      {methods.length === 0 ? (
        <div className="mt-8">
          <InfoNote tone="warning">
            Ordering is not available yet. Please <Link to="/contact" className="font-semibold underline">contact us</Link>.
          </InfoNote>
        </div>
      ) : (
        <form noValidate onSubmit={submit} className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="space-y-6">
            <Card>
              <CardHeader title="Delivery details" />
              <CardBody className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  {input('name', 'Full name', { autoComplete: 'name', maxLength: 120 })}
                  {input('phone', 'Phone', { type: 'tel', autoComplete: 'tel', maxLength: 32, placeholder: '03XX XXXXXXX' })}
                </div>
                <FormField label="Address" htmlFor="order-address" required error={errors.address}>
                  <Textarea id="order-address" rows={2} autoComplete="street-address" maxLength={500} value={fields.address} onChange={(event) => set('address', event.target.value)} />
                </FormField>
                <div className="grid gap-4 sm:grid-cols-2">
                  {input('city', 'City', { autoComplete: 'address-level2', maxLength: 80 })}
                  {input('email', 'Email (optional)', { type: 'email', autoComplete: 'email', maxLength: 255 }, false)}
                </div>
                <FormField label="Note (optional)" htmlFor="order-note">
                  <Textarea id="order-note" rows={2} maxLength={1000} value={fields.note} onChange={(event) => set('note', event.target.value)} />
                </FormField>
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="Payment" description="Pay online, or send the total to one of the accounts and attach the receipt." />
              <CardBody className="space-y-4">
                <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Payment method">
                  {methods.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      role="radio"
                      aria-checked={selected.id === item.id}
                      onClick={() => setMethod(item.id)}
                      className={clsx(
                        'rounded-xl border px-4 py-2 text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600',
                        selected.id === item.id
                          ? 'border-brand-600 bg-brand-50 text-brand-800 dark:bg-brand-950/40 dark:text-brand-200'
                          : 'border-ink-200 text-ink-700 dark:border-ink-700 dark:text-ink-200',
                      )}
                    >
                      {item.name}
                    </button>
                  ))}
                </div>
                {online ? (
                  <InfoNote tone="info">
                    You will go to a secure payment page to pay {money(total)}. Your order is confirmed as soon as the payment arrives.
                  </InfoNote>
                ) : (
                  <>
                {selected.accountNumber ? (
                  <dl className="space-y-1 rounded-xl bg-ink-100/60 p-3 text-sm dark:bg-ink-800/50">
                    {[
                      ['Bank', selected.bankName],
                      ['Account title', selected.accountName],
                      ['Account number', selected.accountNumber],
                      ['Amount', money(total)],
                    ]
                      .filter(([, value]) => value)
                      .map(([label, value]) => (
                        <div key={label} className="flex justify-between gap-3">
                          <dt className="text-ink-500">{label}</dt>
                          <dd className="font-semibold">{value}</dd>
                        </div>
                      ))}
                  </dl>
                ) : (
                  <InfoNote tone="warning">Account details for this method are not listed. Please get them from our team before paying.</InfoNote>
                )}
                {input('paymentReference', 'Transaction ID / payment reference', { maxLength: 160 })}
                <FormField label="Payment receipt" required>
                  <FileUpload
                    label="Payment receipt"
                    value={receipt}
                    onChange={(value) => {
                      setReceipt(value);
                      setErrors((current) => ({ ...current, receipt: '' }));
                    }}
                    error={errors.receipt}
                  />
                </FormField>
                  </>
                )}
              </CardBody>
            </Card>
          </div>

          <Card className="h-fit lg:sticky lg:top-24">
            <CardHeader title="Your order" />
            <CardBody className="space-y-4">
              <ul className="space-y-3">
                {items.map(({ product, quantity }) => (
                  <li key={product.id} className="flex gap-3">
                    <ProductPhoto url={product.images[0]?.url} alt="" className="h-14 w-14 shrink-0 rounded-xl" />
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-sm font-semibold">{product.name}</p>
                      <p className="text-xs text-ink-500">
                        {quantity} × {money(product.price)}
                      </p>
                    </div>
                    <p className="text-sm font-semibold tabular-nums">{money(product.price * quantity)}</p>
                  </li>
                ))}
              </ul>
              <Link to="/cart" className="inline-block text-xs font-medium text-brand-700 underline">
                Change items or quantities
              </Link>
              {items.some((item) => item.product.returnPolicy) && (
                <div className="space-y-1 text-xs text-ink-500">
                  {items
                    .filter((item) => item.product.returnPolicy)
                    .map((item) => (
                      <div key={item.product.id}>
                        <strong>{item.product.name}:</strong>
                        <RichText html={item.product.returnPolicy} className="[&_p]:mt-1" />
                      </div>
                    ))}
                </div>
              )}
              {gone.length > 0 && (
                <InfoNote tone="warning">Some products in your cart are no longer available and are not part of this order.</InfoNote>
              )}
              <dl className="space-y-1 border-t border-ink-100 pt-3 text-sm dark:border-ink-800">
                <div className="flex justify-between">
                  <dt className="text-ink-500">Items</dt>
                  <dd>{money(goods)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-ink-500">Delivery</dt>
                  <dd>{delivery > 0 ? money(delivery) : 'Free'}</dd>
                </div>
                <div className="flex justify-between text-base font-bold">
                  <dt>Total</dt>
                  <dd>{money(total)}</dd>
                </div>
              </dl>
              {captcha.widget}
              <Button type="submit" size="lg" fullWidth loading={place.isPending}>
                {online ? `Pay ${money(total)} online` : 'Place order'}
              </Button>
              <p className="text-xs text-ink-500">
                We use your details to deliver this order. See our <Link to="/privacy" className="underline">privacy policy</Link>.
              </p>
            </CardBody>
          </Card>
        </form>
      )}
    </div>
  );
}
