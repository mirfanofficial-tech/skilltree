import type { AffiliateProfile, Enrollment, User } from '@/types';
import { api } from './apiClient';

export const userService = {
  me: () => api.get<User>('/users/me'),
  updateProfile: (payload: { name: string; avatarUrl?: string }) =>
    api.patch<User>('/users/me', payload),
  changePassword: (payload: { currentPassword: string; newPassword: string }) =>
    api.post<{ success: boolean; message: string }>('/users/me/change-password', payload),
  uploadAvatar: (image: string) => api.post<User>('/users/me/avatar', { image }),
  becomeAffiliate: () => api.post<AffiliateProfile>('/users/me/become-affiliate'),
  enrollments: () => api.get<Enrollment[]>('/enrollments'),
  enrollmentForCourse: (courseId: string) =>
    api.get<Enrollment | null>(`/enrollments/${courseId}`),
  completeLesson: (payload: { courseId: string; lessonId: string }) =>
    api.post<Enrollment>('/lessons/complete', payload),
};
