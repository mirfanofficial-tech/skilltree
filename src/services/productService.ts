import type { AdminProduct, Product, ProductCategory, ProductImage, ProductInput } from '@/types';
import { api, uploadFile } from './apiClient';

export const productService = {
  /** Products on sale, newest first. */
  list: () => api.get<Product[]>('/products'),
  bySlug: (slug: string) => api.get<Product>(`/products/${encodeURIComponent(slug)}`),
  adminList: () => api.get<AdminProduct[]>('/admin/products'),
  create: (input: ProductInput) => api.post<AdminProduct>('/admin/products', input),
  update: (id: string, input: ProductInput) => api.put<AdminProduct>(`/admin/products/${id}`, input),
  remove: (id: string) => api.delete<{ deleted: boolean }>(`/admin/products/${id}`),
  uploadImage: (image: string) => api.post<ProductImage>('/admin/product-images', { image }),
  uploadVideo: (file: File, onProgress?: (percent: number) => void) =>
    uploadFile<ProductImage>('/admin/product-videos', file, onProgress),
  categories: () => api.get<ProductCategory[]>('/admin/product-categories'),
  createCategory: (name: string, sortOrder: number) =>
    api.post<ProductCategory>('/admin/product-categories', { name, sortOrder }),
  updateCategory: (id: string, name: string, sortOrder: number) =>
    api.put<ProductCategory>(`/admin/product-categories/${id}`, { name, sortOrder }),
  removeCategory: (id: string) => api.delete<{ deleted: boolean }>(`/admin/product-categories/${id}`),
};
