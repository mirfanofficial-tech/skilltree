import type { ContentKind, ContentMap } from '@/types';
import { api } from './apiClient';

export type ContentInput<K extends ContentKind> = Omit<ContentMap[K], 'id'>;

export const contentService = {
  /** Active items only, in display order. */
  list: <K extends ContentKind>(kind: K) => api.get<ContentMap[K][]>(`/${kind}`),
  adminList: <K extends ContentKind>(kind: K) => api.get<ContentMap[K][]>(`/admin/${kind}`),
  create: <K extends ContentKind>(kind: K, payload: ContentInput<K>) =>
    api.post<ContentMap[K]>(`/admin/${kind}`, payload),
  update: <K extends ContentKind>(kind: K, id: string, payload: ContentInput<K>) =>
    api.put<ContentMap[K]>(`/admin/${kind}/${id}`, payload),
  remove: (kind: ContentKind, id: string) => api.delete<{ deleted: boolean }>(`/admin/${kind}/${id}`),
};
