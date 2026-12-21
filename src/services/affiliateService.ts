import type { AffiliateDashboard, AffiliateProfile, AffiliateShop, Leaderboard, Paginated, Payout, Referral } from '@/types';
import { api } from './apiClient';

export interface PayoutRequest {
  amount: number;
  method: string;
  accountDetails: string;
}

export type CommissionKind = 'product' | 'package';

export interface CommissionSummary {
  kind: CommissionKind;
  periods: { today: number; last7Days: number; last30Days: number; total: number };
  earnings: { pending: number; approved: number; paid: number; total: number };
  items: Referral[];
}

export const affiliateService = {
  /** Commission on shop products or on packages, with its own totals and sales. */
  commissions: (kind: CommissionKind) =>
    api.get<CommissionSummary>('/affiliate/commissions', { kind, tzOffset: new Date().getTimezoneOffset() }),
  me: () => api.get<AffiliateProfile | null>('/affiliate/me'),
  dashboard: () => api.get<AffiliateDashboard>('/affiliate/dashboard', { tzOffset: new Date().getTimezoneOffset() }),
  /** Products to sell, with clicks, sales and earnings for the last `days` (0 for all time). */
  shop: (days: number) => api.get<AffiliateShop>('/affiliate/shop', { days }),
  leaderboard: () => api.get<Leaderboard>('/affiliate/leaderboard'),
  referrals: (params?: Record<string, string | number | boolean | undefined>) =>
    api.get<Paginated<Referral>>('/affiliate/referrals', params),
  payouts: (params?: Record<string, string | number | boolean | undefined>) =>
    api.get<Paginated<Payout>>('/affiliate/payouts', params),
  requestPayout: (payload: PayoutRequest) => api.post<Payout>('/affiliate/payouts', payload),
};
