import type {
  ReviewInput,
  ShopOrder,
  ShopOrderAction,
  ShopOrderInput,
  ShopOrderPage,
  ShopReport,
  TrackedOrder,
} from '@/types';
import { api } from './apiClient';

export const shopOrderService = {
  place: (input: ShopOrderInput) => api.post<TrackedOrder>('/shop-orders', input),
  review: (input: ReviewInput) => api.post<{ id: string }>('/shop-orders/review', input),
  /** A fresh payment link for an order whose online payment was not finished. */
  payAgain: (orderNumber: string, phone: string) =>
    api.post<{ checkoutUrl: string }>('/shop-orders/pay', { orderNumber, phone }),
  track: (orderNumber: string, phone: string) =>
    api.post<TrackedOrder>('/shop-orders/track', { orderNumber, phone }),
  report: (days: number) => api.get<ShopReport>('/admin/shop-reports', { days }),
  adminList: (params: { status: string; search: string; page: number; pageSize: number }) =>
    api.get<ShopOrderPage>('/admin/product-orders', params),
  adminGet: (id: string) => api.get<ShopOrder>(`/admin/product-orders/${id}`),
  receipt: (id: string) => api.get<{ image: string }>(`/admin/product-orders/${id}/receipt`),
  act: (id: string, input: ShopOrderAction) =>
    api.post<ShopOrder>(`/admin/product-orders/${id}/status`, input),
};
