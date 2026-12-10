import type { BadgeVariant } from '@/components/ui/Badge';
import type { ShopOrder, ShopOrderStatus } from '@/types';
import { formatCurrency } from './format';

export const ORDER_STATUS: Record<ShopOrderStatus, { label: string; badge: BadgeVariant }> = {
  pending: { label: 'Checking payment', badge: 'warning' },
  confirmed: { label: 'Confirmed', badge: 'info' },
  shipped: { label: 'Shipped', badge: 'brand' },
  delivered: { label: 'Delivered', badge: 'success' },
  rejected: { label: 'Rejected', badge: 'danger' },
  cancelled: { label: 'Cancelled', badge: 'danger' },
  returned: { label: 'Returned', badge: 'neutral' },
};

/** A WhatsApp chat with the customer, with a greeting that names the order. */
export function whatsappLink(order: ShopOrder): string {
  const digits = order.phone.replace(/\D/g, '');
  // Local numbers are written 03…; WhatsApp needs the country code.
  const number = digits.startsWith('0') ? `92${digits.slice(1)}` : digits;
  const text = `Hello ${order.customerName}, this is SkillTree about your order ${order.number} (${order.productName} x ${order.quantity}, ${formatCurrency(order.total, order.currency)}).`;
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}
