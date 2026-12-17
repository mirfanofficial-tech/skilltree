import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { Check, ShoppingCart } from 'lucide-react';
import { QuantityStepper } from '@/components/shop/QuantityStepper';
import { Button } from '@/components/ui/Button';
import { MAX_PER_PRODUCT, useCart } from '@/context/CartContext';
import type { Product } from '@/types';
import { notify } from '@/utils/toast';

/** Quantity box and Add to cart button for one product. */
export function useAddToCart(product: Pick<Product, 'id' | 'name' | 'stock'>) {
  const cart = useCart();
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const timer = useRef<number>();
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const most = Math.min(product.stock, MAX_PER_PRODUCT);
  const inCart = cart.lines.find((line) => line.productId === product.id)?.quantity ?? 0;

  /** Puts the chosen quantity in the cart. Returns false when nothing more can be added. */
  const addToCart = (silent = false): boolean => {
    if (inCart >= most) {
      notify.info(`Your cart already has all ${most} available.`);
      return false;
    }
    cart.add(product.id, quantity, most);
    if (inCart + quantity > most) notify.info(`Only ${most} available, so that is all your cart holds.`);
    else if (!silent) notify.success(`${product.name} added to your cart.`);
    setAdded(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setAdded(false), 1800);
    return true;
  };
  return { quantity, setQuantity, most, inCart, added, addToCart };
}

export function AddToCart({
  product,
  size = 'md',
  compact,
  className,
}: {
  product: Pick<Product, 'id' | 'name' | 'stock'>;
  size?: 'sm' | 'md';
  compact?: boolean;
  className?: string;
}) {
  const { quantity, setQuantity, most, inCart, added, addToCart } = useAddToCart(product);

  if (product.stock === 0) {
    return (
      <Button type="button" size={size} variant="outline" fullWidth disabled className={className}>
        Out of stock
      </Button>
    );
  }
  return (
    <div className={clsx('flex flex-wrap items-center gap-2', className)}>
      <QuantityStepper value={quantity} onChange={setQuantity} max={most} label={product.name} compact={compact} />
      <Button type="button" size={size} className="min-w-[8rem] flex-1" onClick={() => addToCart()} aria-live="polite">
        {added ? (
          <>
            <Check className="h-4 w-4" aria-hidden="true" /> Added
          </>
        ) : (
          <>
            <ShoppingCart className="h-4 w-4" aria-hidden="true" /> Add to cart
          </>
        )}
      </Button>
      {inCart > 0 && !added && <span className="sr-only">{inCart} already in your cart</span>}
    </div>
  );
}
