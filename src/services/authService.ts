import type { AuthResponse, Tokens, User } from '@/types';
import { getRefCookie } from '@/utils/referral';
import { api } from './apiClient';

export const authService = {
  login: (email: string, password: string, captchaToken?: string) =>
    api.post<AuthResponse>('/auth/login', { email, password, captchaToken }),
  register: (payload: { name: string; email: string; password: string; phone?: string; sponsorCode?: string; captchaToken?: string }) =>
    api.post<AuthResponse>('/auth/register', {
      name: payload.name,
      full_name: payload.name,
      email: payload.email,
      password: payload.password,
      phone: payload.phone?.trim() || undefined,
      captchaToken: payload.captchaToken,
      // The sponsor code typed on the form wins over the one remembered from a referral link.
      referral_code: payload.sponsorCode?.trim() || getRefCookie(),
    }),
  /** Whether a sponsor code is real, with the sponsor's short name and rank. */
  checkSponsor: (code: string) =>
    api.get<{ valid: boolean; name?: string; rank?: string | null; joined?: string | null }>(
      `/sponsors/${encodeURIComponent(code.trim())}`,
    ),
  me: () => api.get<User>('/auth/me'),
  refresh: (refreshToken: string) => api.post<Tokens>('/auth/refresh', { refreshToken }),
  forgotPassword: (email: string) =>
    api.post<{ success: boolean; message: string }>('/auth/forgot-password', { email }),
  resetPassword: (payload: { email: string; token?: string; password: string }) =>
    api.post<{ success: boolean; message: string }>('/auth/reset-password', payload),
  verifyEmail: (token?: string) =>
    api.post<{ success: boolean; user: User }>('/auth/verify-email', { token }),
};
