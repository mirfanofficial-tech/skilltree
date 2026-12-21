import { AnimatePresence, motion } from 'framer-motion';
import { Controller, useFormContext } from 'react-hook-form';
import { CreditCard, Landmark, Smartphone } from 'lucide-react';
import { z } from 'zod';
import { SlideFade } from '@/components/animation/SlideFade';
import { FileUpload } from '@/components/ui/FileUpload';
import { FormField, Input } from '@/components/ui/FormField';
import { InfoNote } from '@/components/ui/Misc';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import type { PaymentMethod } from '@/types';
import { formatCurrency } from '@/utils/format';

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

/** The payment fields shared by checkout and the register page. */
export const paymentShape = {
  paymentMethod: z.enum(['gateway', 'jazzcash', 'easypaisa', 'bank_transfer']),
  proofUrl: z.string(),
  paymentReference: z.string().trim(),
};
export type PaymentValues = { paymentMethod: 'gateway' | 'jazzcash' | 'easypaisa' | 'bank_transfer'; proofUrl: string; paymentReference: string };

/** Paying online needs no receipt; the other methods need a receipt picture and a transaction ID. */
export function checkPayment(
  values: PaymentValues,
  context: z.RefinementCtx,
) {
  if (values.paymentMethod === 'gateway') return;
  if (!values.proofUrl) {
    context.addIssue({ code: 'custom', path: ['proofUrl'], message: 'Attach an image of your payment receipt.' });
  }
  if (!values.paymentReference) {
    context.addIssue({
      code: 'custom',
      path: ['paymentReference'],
      message: 'Enter the transaction ID or payment reference.',
    });
  }
}

/** Method choice, account details and receipt upload. Must sit inside a react-hook-form provider. */
export function PaymentFields({ methods, price, currency }: { methods: PaymentMethod[]; price: number; currency: string }) {
  const { register, control, watch, formState: { errors } } = useFormContext<PaymentValues>();
  const reduced = useReducedMotion();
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

  return (
    <div className="space-y-6">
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
        {manualCopy === null ? (
          <InfoNote tone="info">
            You will go to a secure payment page to pay for this order. When you are done you come
            back here and your courses unlock straight away.
          </InfoNote>
        ) : (
        <div className="space-y-4">
          {!selectedMethod?.accountNumber && (
            <InfoNote tone="warning">
              Account details for this method are not listed here. Please get them from our team before
              paying.
            </InfoNote>
          )}
          {selectedMethod?.accountNumber && (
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
                    {formatCurrency(price, currency)}
                  </dd>
                </div>
              </dl>
            </div>
          )}
          <InfoNote tone="info">
            {manualCopy.instructions} Your order stays pending until an admin verifies the payment.
          </InfoNote>
          <FormField
            label={manualCopy.referenceLabel}
            htmlFor="payment-reference"
            required
            error={errors.paymentReference?.message}
          >
            <Input
              id="payment-reference"
              placeholder={manualCopy.referencePlaceholder}
              aria-invalid={Boolean(errors.paymentReference)}
              {...register('paymentReference')}
            />
          </FormField>
          <FormField
            label={manualCopy.proofLabel}
            required
            error={errors.proofUrl?.message}
          >
            <Controller
              control={control}
              name="proofUrl"
              render={({ field }) => (
                <FileUpload
                  label="Payment receipt"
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
    </div>
  );
}
