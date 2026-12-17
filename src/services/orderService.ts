import type { Invoice, Order, Paginated, PaymentMethodType } from '@/types';
import { api } from './apiClient';

export interface CreateOrderPayload {
  packageId: string;
  paymentMethod: PaymentMethodType;
  proofUrl?: string;
  paymentReference?: string;
  notes?: string;
  /** Read from the 30-day ref cookie by the checkout page. */
  affiliateCode?: string | null;
}

export const orderService = {
  /** `checkoutUrl` is set for online payment: the buyer is sent there to pay. */
  create: (payload: CreateOrderPayload) => api.post<Order & { checkoutUrl?: string }>('/orders', payload),
  list: (params?: Record<string, string | number | boolean | undefined>) =>
    api.get<Paginated<Order>>('/orders', params),
  detail: (id: string) => api.get<Order>(`/orders/${id}`),
  invoice: (id: string) => api.get<Invoice>(`/orders/${id}/invoice`),
};
