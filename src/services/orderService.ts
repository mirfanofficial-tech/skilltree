import type { DiscountCheck, Invoice, Order, Paginated, PaymentMethodType } from '@/types';
import { api } from './apiClient';

export interface CreateOrderPayload {
  packageId: string;
  paymentMethod: PaymentMethodType;
  proofUrl?: string;
  paymentReference?: string;
  notes?: string;
  discountCode?: string;
  /** Read from the 30-day ref cookie by the checkout page. */
  affiliateCode?: string | null;
}

export const orderService = {
  /** What a discount code would take off a package, or why it cannot be used. */
  checkDiscount: (code: string, packageId: string) =>
    api.post<DiscountCheck>('/discounts/check', { code, packageId }),
  /** `checkoutUrl` is set for online payment: the buyer is sent there to pay. */
  create: (payload: CreateOrderPayload) => api.post<Order & { checkoutUrl?: string }>('/orders', payload),
  list: (params?: Record<string, string | number | boolean | undefined>) =>
    api.get<Paginated<Order>>('/orders', params),
  detail: (id: string) => api.get<Order>(`/orders/${id}`),
  invoice: (id: string) => api.get<Invoice>(`/orders/${id}/invoice`),
};
