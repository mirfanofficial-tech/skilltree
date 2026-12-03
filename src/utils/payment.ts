import type { PaymentMethodType } from '@/types';
import { titleCase } from '@/utils/format';

export const PAYMENT_METHOD_LABELS: Record<PaymentMethodType, string> = {
  gateway: 'Card / instant gateway',
  jazzcash: 'JazzCash',
  easypaisa: 'EasyPaisa',
  bank_transfer: 'Bank account',
};

/** Compact labels for tables and badges. */
export const PAYMENT_METHOD_SHORT_LABELS: Record<PaymentMethodType, string> = {
  gateway: 'Card gateway',
  jazzcash: 'JazzCash',
  easypaisa: 'EasyPaisa',
  bank_transfer: 'Bank account',
};

/** Methods that stay pending until an admin verifies the payment. */
export const MANUAL_PAYMENT_METHODS: readonly PaymentMethodType[] = [
  'jazzcash',
  'easypaisa',
  'bank_transfer',
];

export function isManualPaymentMethod(method: string | undefined): boolean {
  return Boolean(method && (MANUAL_PAYMENT_METHODS as readonly string[]).includes(method));
}

export function paymentMethodLabel(method: string | undefined): string {
  if (!method) return '—';
  return PAYMENT_METHOD_LABELS[method as PaymentMethodType] ?? titleCase(method);
}

export function paymentMethodShortLabel(method: string | undefined): string {
  if (!method) return '—';
  return PAYMENT_METHOD_SHORT_LABELS[method as PaymentMethodType] ?? titleCase(method);
}
