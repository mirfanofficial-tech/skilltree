import type {
  CaptchaConfig,
  AdminDashboard,
  AffiliateProfile,
  AuditLog,
  Course,
  CourseInput,
  DiscountCode,
  DiscountInput,
  Order,
  Package,
  PackageInput,
  Paginated,
  Payout,
  PayoutStatus,
  RankInput,
  RankTier,
  Referral,
  Settings,
  User,
} from '@/types';
import { api, downloadFile } from './apiClient';

export type AdminParams = Record<string, string | number | boolean | undefined>;

export const adminService = {
  dashboard: () => api.get<AdminDashboard>('/admin/dashboard'),

  packages: (params?: AdminParams) => api.get<Paginated<Package>>('/admin/packages', params),
  package: (id: string) => api.get<Package>(`/admin/packages/${id}`),
  createPackage: (payload: PackageInput) => api.post<Package>('/admin/packages', payload),
  updatePackage: (id: string, payload: PackageInput) => api.put<Package>(`/admin/packages/${id}`, payload),
  setPackageStatus: (id: string, status: Package['status']) =>
    api.patch<Package>(`/admin/packages/${id}/status`, { status }),
  reorderPackages: (ids: string[]) => api.post<Package[]>('/admin/packages/reorder', { ids }),

  moveCourse: (id: string, direction: 'up' | 'down') =>
    api.post<{ moved: boolean; sortOrder: number }>(`/admin/courses/${id}/move`, { direction }),
  courses: (params?: AdminParams) => api.get<Paginated<Course>>('/admin/courses', params),
  course: (id: string) => api.get<Course>(`/admin/courses/${id}`),
  uploadCourseImage: (image: string) => api.post<{ key: string; url: string }>('/admin/course-images', { image }),
  createCourse: (payload: CourseInput) => api.post<Course>('/admin/courses', payload),
  updateCourse: (id: string, payload: CourseInput) => api.put<Course>(`/admin/courses/${id}`, payload),
  saveLessons: (id: string, lessons: CourseInput['lessons']) => api.put<Course>(`/admin/courses/${id}`, { lessons }),
  setCourseStatus: (id: string, status: Course['status']) =>
    api.patch<Course>(`/admin/courses/${id}/status`, { status }),
  reorderLessons: (courseId: string, ids: string[]) =>
    api.post<Course>(`/admin/courses/${courseId}/lessons/reorder`, { ids }),

  users: (params?: AdminParams) => api.get<Paginated<User>>('/admin/users', params),
  user: (id: string) => api.get<User>(`/admin/users/${id}`),
  setUserStatus: (id: string, status: User['status']) =>
    api.patch<User>(`/admin/users/${id}/status`, { status }),

  orders: (params?: AdminParams) => api.get<Paginated<Order>>('/admin/orders', params),
  order: (id: string) => api.get<Order>(`/admin/orders/${id}`),
  orderAction: (id: string, action: 'approve' | 'refund' | 'reject', notes?: string) =>
    api.post<Order>(`/admin/orders/${id}/${action}`, { notes }),

  approveDueCommissions: () => api.post<{ approved: number }>('/admin/commissions/approve-due'),

  affiliates: (params?: AdminParams) => api.get<Paginated<AffiliateProfile>>('/admin/affiliates', params),
  deleteAffiliate: (id: string) => api.delete<{ deleted: boolean }>(`/admin/affiliates/${id}`),
  setAffiliateStatus: (id: string, status: AffiliateProfile['status']) =>
    api.patch<AffiliateProfile>(`/admin/affiliates/${id}/status`, { status }),
  affiliateReferrals: (id: string, params?: AdminParams) =>
    api.get<Paginated<Referral>>(`/admin/affiliates/${id}/referrals`, params),

  discounts: () => api.get<DiscountCode[]>('/admin/discounts'),
  createDiscount: (payload: DiscountInput) => api.post<DiscountCode>('/admin/discounts', payload),
  updateDiscount: (id: string, payload: DiscountInput) => api.put<DiscountCode>(`/admin/discounts/${id}`, payload),
  deleteDiscount: (id: string) => api.delete<{ deleted: boolean }>(`/admin/discounts/${id}`),
  ranks: () => api.get<RankTier[]>('/admin/ranks'),
  createRank: (payload: RankInput) => api.post<RankTier>('/admin/ranks', payload),
  updateRank: (id: string, payload: RankInput) => api.put<RankTier>(`/admin/ranks/${id}`, payload),
  deleteRank: (id: string) => api.delete<{ deleted: boolean }>(`/admin/ranks/${id}`),
  recalculateRanks: () => api.post<{ updated: number }>('/admin/ranks/recalculate'),

  payouts: (params?: AdminParams) => api.get<Paginated<Payout>>('/admin/payouts', params),
  updatePayout: (id: string, payload: { status: PayoutStatus; notes?: string }) =>
    api.patch<Payout>(`/admin/payouts/${id}`, payload),

  settings: () => api.get<Settings>('/admin/settings'),
  updateSettings: (payload: Settings) => api.put<Settings>('/admin/settings', payload),
  auditLogs: (params?: AdminParams) => api.get<Paginated<AuditLog>>('/admin/audit-logs', params),
  downloadBackup: (password: string) => downloadFile('/admin/backups', { password }),
  captcha: () => api.get<CaptchaConfig>('/admin/captcha'),
  saveCaptcha: (payload: { enabled: boolean; siteKey: string; secretKey: string; captchaToken: string }) =>
    api.put<CaptchaConfig>('/admin/captcha', payload),
  resetDemo: () => api.post<{ success: boolean }>('/admin/demo/reset'),
};
