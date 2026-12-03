import type { Course, Package, Paginated, PublicSettings } from '@/types';
import { api } from './apiClient';

export type CatalogParams = Record<string, string | number | boolean | undefined>;

export const catalogService = {
  packages: (params?: CatalogParams) => api.get<Paginated<Package>>('/packages', params),
  packageBySlug: (slug: string) => api.get<Package>(`/packages/${slug}`),
  courses: (params?: CatalogParams) => api.get<Course[]>('/courses', params),
  courseBySlug: (slug: string) => api.get<Course>(`/courses/${slug}`),
  publicSettings: () => api.get<PublicSettings>('/settings/public'),
  contact: (payload: { name: string; email: string; subject?: string; message: string }) =>
    api.post<{ success: boolean; message: string }>('/contact', payload),
};
