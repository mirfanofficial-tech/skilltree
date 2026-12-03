import type { AdminRole, AdminRoleInput, StaffAccess, StaffInput, StaffMember } from '@/types';
import { api } from './apiClient';

export const roleService = {
  roles: () => api.get<AdminRole[]>('/admin/roles'),
  createRole: (payload: AdminRoleInput) => api.post<AdminRole>('/admin/roles', payload),
  updateRole: (id: string, payload: AdminRoleInput) => api.put<AdminRole>(`/admin/roles/${id}`, payload),
  deleteRole: (id: string) => api.delete<{ deleted: boolean }>(`/admin/roles/${id}`),
  staff: () => api.get<StaffMember[]>('/admin/staff'),
  addStaff: (payload: StaffInput) => api.post<StaffMember>('/admin/staff', payload),
  changeStaff: (id: string, payload: StaffAccess) => api.patch<StaffMember>(`/admin/staff/${id}`, payload),
  removeStaff: (id: string) => api.delete<{ deleted: boolean }>(`/admin/staff/${id}`),
};
