import type { Lead, LeadInput, LeadPage, LeadStatus } from '@/types';
import { api } from './apiClient';

export const leadService = {
  /** From the website popup. */
  submit: (input: LeadInput) => api.post<{ success: boolean; message: string }>('/leads', input),
  list: (params: { status: string; search: string; page: number; pageSize: number }) =>
    api.get<LeadPage>('/admin/leads', params),
  update: (id: string, input: { status?: LeadStatus; staffNote?: string }) =>
    api.patch<Lead>(`/admin/leads/${id}`, input),
  remove: (id: string) => api.delete<{ deleted: boolean }>(`/admin/leads/${id}`),
};
