import type { BadgeVariant } from '@/components/ui/Badge';
import type { ShopOrderStatus, TrackedOrder } from '@/types';
import { formatCurrency } from './format';

export const ORDER_STATUS: Record<ShopOrderStatus, { label: string; badge: BadgeVariant }> = {
  unpaid: { label: 'Waiting for payment', badge: 'neutral' },
  pending: { label: 'Checking payment', badge: 'warning' },
  confirmed: { label: 'Confirmed', badge: 'info' },
  shipped: { label: 'Shipped', badge: 'brand' },
  delivered: { label: 'Delivered', badge: 'success' },
  rejected: { label: 'Rejected', badge: 'danger' },
  cancelled: { label: 'Cancelled', badge: 'danger' },
  returned: { label: 'Returned', badge: 'neutral' },
};

/** What was bought, in a few words: "Wallet × 2", or "Wallet + 1 more (3 items)". */
export function orderSummary(order: Pick<TrackedOrder, 'productName' | 'quantity'> & { items: Array<{ name: string }> }): string {
  return order.items.length > 1 ? `${order.productName} (${order.quantity} items)` : `${order.productName} × ${order.quantity}`;
}

/** A WhatsApp chat with the customer, with a greeting that names the order. */
export function whatsappLink(order: TrackedOrder & { phone: string; customerName: string }): string {
  const digits = order.phone.replace(/\D/g, '');
  // Local numbers are written 03…; WhatsApp needs the country code.
  const number = digits.startsWith('0') ? `92${digits.slice(1)}` : digits;
  const text = `Hello ${order.customerName}, this is SkillsTree about your order ${order.number} (${orderSummary(order)}, ${formatCurrency(order.total, order.currency)}).`;
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}
