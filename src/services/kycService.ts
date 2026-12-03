import type { KycDetail, KycForm, KycStatusInfo, KycSummary, Paginated } from '@/types';
import { api } from './apiClient';

export const kycService = {
  mine: () => api.get<KycStatusInfo>('/kyc'),
  submit: (payload: KycForm) => api.post<KycStatusInfo>('/kyc', payload),
  adminList: (params: Record<string, string | number | undefined>) =>
    api.get<Paginated<KycSummary>>('/admin/kyc', params),
  adminDetail: (id: string) => api.get<KycDetail>(`/admin/kyc/${id}`),
  review: (id: string, payload: { status: 'approved' | 'rejected'; note: string }) =>
    api.patch<KycSummary>(`/admin/kyc/${id}`, payload),
};
