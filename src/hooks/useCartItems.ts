import { useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { MAX_PER_PRODUCT, useCart } from '@/context/CartContext';
import { catalogService } from '@/services/catalogService';
import { productService } from '@/services/productService';
import type { Product } from '@/types';

export interface CartItem {
  product: Product;
  quantity: number;
}

/**
 * The cart with fresh details from the shop. Products that are gone are reported in
 * `gone`; quantities above the stock now available are lowered to match.
 */
export function useCartItems() {
  const cart = useCart();
  const query = useQuery({ queryKey: ['products'], queryFn: productService.list });
  const products = query.data;

  const { items, gone } = useMemo(() => {
    const byId = new Map((products ?? []).map((product) => [product.id, product]));
    const found: CartItem[] = [];
    const missing: string[] = [];
    for (const line of cart.lines) {
      const product = byId.get(line.productId);
      if (!products) continue;
      if (!product || product.stock === 0) missing.push(line.productId);
      else found.push({ product, quantity: Math.min(line.quantity, product.stock, MAX_PER_PRODUCT) });
    }
    return { items: found, gone: missing };
  }, [cart.lines, products]);

  // Keep what is stored in step with what the shop can really supply.
  useEffect(() => {
    for (const item of items) {
      const line = cart.lines.find((entry) => entry.productId === item.product.id);
      if (line && line.quantity !== item.quantity) cart.setQuantity(item.product.id, item.quantity, item.quantity);
    }
  }, [items, cart]);

  const goods = items.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
  // One delivery charge per order, set by the admin.
  const settings = useQuery({ queryKey: ['settings', 'public'], queryFn: catalogService.publicSettings });
  const delivery = items.length ? (settings.data?.deliveryFee ?? 0) : 0;
  return {
    items,
    gone,
    goods,
    delivery,
    total: goods + delivery,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}
