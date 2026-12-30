/** Admin permissions. The API enforces them; this only decides what to show. */
import type { User } from '@/types';

export const PERMISSION_SECTIONS = [
  { key: 'overview', label: 'Overview', manage: false },
  { key: 'packages', label: 'Packages', manage: true },
  { key: 'courses', label: 'Courses & lessons', manage: true },
  { key: 'users', label: 'Users', manage: true },
  { key: 'orders', label: 'Orders & receipts', manage: true },
  { key: 'affiliates', label: 'Affiliates & commissions', manage: true },
  { key: 'ranks', label: 'Ranks', manage: true },
  { key: 'payouts', label: 'Payouts', manage: true },
  { key: 'kyc', label: 'KYC requests', manage: true },
  { key: 'content', label: 'Reviews, team, FAQs & community', manage: true },
  { key: 'products', label: 'Products', manage: true },
  { key: 'product_orders', label: 'Product orders & receipts', manage: true },
  { key: 'leads', label: 'Leads (website enquiries)', manage: true },
  { key: 'settings', label: 'Settings & payment accounts', manage: true },
  { key: 'audit', label: 'Audit log', manage: false },
] as const;

/** First segment after /admin to the section guarding it ('' is the overview). */
const PAGE_SECTIONS: Record<string, string> = {
  '': 'overview',
  packages: 'packages',
  discounts: 'packages',
  courses: 'courses',
  products: 'products',
  'product-orders': 'product_orders',
  'product-reviews': 'products',
  'return-policy': 'products',
  'shop-reports': 'overview',
  users: 'users',
  orders: 'orders',
  affiliates: 'affiliates',
  ranks: 'ranks',
  payouts: 'payouts',
  kyc: 'kyc',
  reviews: 'content',
  team: 'content',
  faqs: 'content',
  community: 'content',
  leads: 'leads',
  settings: 'settings',
  'audit-log': 'audit',
};

export const can = (user: User | null | undefined, permission: string) =>
  Boolean(user?.isSuperAdmin || user?.permissions?.includes(permission));

export type PageAccess = 'full' | 'view' | 'none';

/** How much of an admin page this person may use. */
export function adminAccess(user: User | null | undefined, path: string): PageAccess {
  if (user?.isSuperAdmin) return 'full';
  const [, , segment = '', ...rest] = path.split('/');
  const section = PAGE_SECTIONS[segment];
  if (!section) return 'none';
  const manages = can(user, `${section}.manage`);
  // "new" and "edit" screens are only useful to someone who can save.
  if (rest.length) return manages ? 'full' : 'none';
  if (manages) return 'full';
  return can(user, `${section}.view`) ? 'view' : 'none';
}

export function firstAdminPage(user: User | null | undefined): string | null {
  const segment = Object.keys(PAGE_SECTIONS).find((key) => adminAccess(user, `/admin/${key}`) !== 'none');
  return segment === undefined ? null : `/admin${segment ? `/${segment}` : ''}`;
}
