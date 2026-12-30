import type {
  AdminProduct,
  AdminProductReview,
  AdminProductReviewPage,
  AdminReviewInput,
  Product,
  ProductCategory,
  ProductImage,
  ProductInput,
  ProductReview,
  ShopReturnPolicy,
} from '@/types';
import { api } from './apiClient';

export const productService = {
  /** Products on sale, newest first. */
  list: () => api.get<Product[]>('/products'),
  bySlug: (slug: string) => api.get<Product>(`/products/${encodeURIComponent(slug)}`),
  reviews: (slug: string) => api.get<ProductReview[]>(`/products/${encodeURIComponent(slug)}/reviews`),
  adminReviews: (page: number) => api.get<AdminProductReviewPage>('/admin/product-reviews', { page, pageSize: 20 }),
  createReview: (input: AdminReviewInput) => api.post<AdminProductReview>('/admin/product-reviews', input),
  updateReview: (id: string, input: AdminReviewInput) =>
    api.put<AdminProductReview>(`/admin/product-reviews/${id}`, input),
  hideReview: (id: string, hidden: boolean) =>
    api.post<Pick<AdminProductReview, 'id' | 'isHidden'>>(`/admin/product-reviews/${id}/hide`, { hidden }),
  removeReview: (id: string) => api.delete<{ deleted: boolean }>(`/admin/product-reviews/${id}`),
  shopReturnPolicy: () => api.get<ShopReturnPolicy>('/shop-return-policy'),
  adminShopReturnPolicy: () => api.get<ShopReturnPolicy>('/admin/shop-return-policy'),
  saveShopReturnPolicy: (html: string) => api.put<ShopReturnPolicy>('/admin/shop-return-policy', { html }),
  adminList: () => api.get<AdminProduct[]>('/admin/products'),
  create: (input: ProductInput) => api.post<AdminProduct>('/admin/products', input),
  update: (id: string, input: ProductInput) => api.put<AdminProduct>(`/admin/products/${id}`, input),
  remove: (id: string) => api.delete<{ deleted: boolean }>(`/admin/products/${id}`),
  uploadImage: (image: string) => api.post<ProductImage>('/admin/product-images', { image }),
  categories: () => api.get<ProductCategory[]>('/admin/product-categories'),
  createCategory: (name: string, sortOrder: number) =>
    api.post<ProductCategory>('/admin/product-categories', { name, sortOrder }),
  updateCategory: (id: string, name: string, sortOrder: number) =>
    api.put<ProductCategory>(`/admin/product-categories/${id}`, { name, sortOrder }),
  removeCategory: (id: string) => api.delete<{ deleted: boolean }>(`/admin/product-categories/${id}`),
};
