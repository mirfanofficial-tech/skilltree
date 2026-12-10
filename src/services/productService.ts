import type { AdminProduct, Product, ProductImage, ProductInput } from '@/types';
import { api } from './apiClient';

export const productService = {
  /** Products on sale, newest first. */
  list: () => api.get<Product[]>('/products'),
  bySlug: (slug: string) => api.get<Product>(`/products/${encodeURIComponent(slug)}`),
  adminList: () => api.get<AdminProduct[]>('/admin/products'),
  create: (input: ProductInput) => api.post<AdminProduct>('/admin/products', input),
  update: (id: string, input: ProductInput) => api.put<AdminProduct>(`/admin/products/${id}`, input),
  remove: (id: string) => api.delete<{ deleted: boolean }>(`/admin/products/${id}`),
  uploadImage: (image: string) => api.post<ProductImage>('/admin/product-images', { image }),
};
