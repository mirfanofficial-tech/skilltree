import type { Product } from '@/types';

export interface ShopFilters {
  /** Category names; empty means every category. */
  categories: string[];
  /** Typed prices, kept as text so a half-typed number is not changed. */
  min: string;
  max: string;
  /** At least this many stars; 0 means any. */
  rating: number;
  /** At least this many units sold; 0 means any. */
  sold: number;
  inStock: boolean;
}

export const NO_FILTERS: ShopFilters = { categories: [], min: '', max: '', rating: 0, sold: 0, inStock: false };

export const RATING_OPTIONS = [
  { value: 0, label: 'Any rating' },
  { value: 4, label: '4 stars and up' },
  { value: 3, label: '3 stars and up' },
  { value: 2, label: '2 stars and up' },
];

export const SOLD_OPTIONS = [
  { value: 0, label: 'Any' },
  { value: 10, label: '10 or more sold' },
  { value: 50, label: '50 or more sold' },
  { value: 100, label: '100 or more sold' },
];

const amount = (text: string): number | null => {
  const value = Number(text.replace(/,/g, '').trim());
  return text.trim() !== '' && Number.isFinite(value) && value >= 0 ? value : null;
};

/** How many filters are switched on. */
export function activeFilters(filters: ShopFilters): number {
  return (
    (filters.categories.length ? 1 : 0) +
    (amount(filters.min) !== null || amount(filters.max) !== null ? 1 : 0) +
    (filters.rating ? 1 : 0) +
    (filters.sold ? 1 : 0) +
    (filters.inStock ? 1 : 0)
  );
}

export function matchesFilters(product: Product, filters: ShopFilters): boolean {
  const min = amount(filters.min);
  const max = amount(filters.max);
  return (
    (filters.categories.length === 0 || filters.categories.includes(product.category)) &&
    (min === null || product.price >= min) &&
    (max === null || product.price <= max) &&
    (!filters.rating || product.rating >= filters.rating) &&
    (!filters.sold || product.sold >= filters.sold) &&
    (!filters.inStock || product.stock > 0)
  );
}
