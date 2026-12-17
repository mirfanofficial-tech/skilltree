import { api } from './apiClient';

export const paymentService = {
  /** Ask the server whether an online payment went through, and settle the order if it did. */
  confirm: (kind: 'shop' | 'package', ref: string) =>
    api.post<{ paid: boolean; kind: 'shop' | 'package'; ref: string }>('/payments/safepay/confirm', { kind, ref }),
};
