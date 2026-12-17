/** The shopping cart: product ids and quantities kept in this browser. Prices always come from the shop. */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

const KEY = 'skilltree_cart_v1';
/** The most of one product an order may hold. */
export const MAX_PER_PRODUCT = 50;

export interface CartLine {
  productId: string;
  quantity: number;
}

interface CartValue {
  lines: CartLine[];
  /** Units across all products. */
  count: number;
  /** Adds units, never going above `max`. */
  add: (productId: string, quantity: number, max?: number) => void;
  setQuantity: (productId: string, quantity: number, max?: number) => void;
  remove: (productId: string) => void;
  clear: () => void;
}

const CartContext = createContext<CartValue | null>(null);

function read(): CartLine[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (line): line is CartLine =>
          typeof line?.productId === 'string' && Number.isInteger(line?.quantity) && line.quantity > 0,
      )
      .map((line) => ({ productId: line.productId, quantity: Math.min(line.quantity, MAX_PER_PRODUCT) }));
  } catch {
    return [];
  }
}

const clamp = (quantity: number, max = MAX_PER_PRODUCT) =>
  Math.max(0, Math.min(Math.floor(quantity) || 0, max, MAX_PER_PRODUCT));

export function CartProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>(read);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(lines));
    } catch {
      // The cart still works for this visit when storage is full or blocked.
    }
  }, [lines]);

  // Another tab changed the cart.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === KEY) setLines(read());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const add = useCallback((productId: string, quantity: number, max?: number) => {
    setLines((current) => {
      const have = current.find((line) => line.productId === productId)?.quantity ?? 0;
      const now = clamp(have + quantity, max);
      if (now === 0) return current;
      return have
        ? current.map((line) => (line.productId === productId ? { ...line, quantity: now } : line))
        : [...current, { productId, quantity: now }];
    });
  }, []);

  const setQuantity = useCallback((productId: string, quantity: number, max?: number) => {
    const next = clamp(quantity, max);
    setLines((current) =>
      next === 0
        ? current.filter((line) => line.productId !== productId)
        : current.map((line) => (line.productId === productId ? { ...line, quantity: next } : line)),
    );
  }, []);

  const remove = useCallback(
    (productId: string) => setLines((current) => current.filter((line) => line.productId !== productId)),
    [],
  );
  const clear = useCallback(() => setLines([]), []);

  const value = useMemo<CartValue>(
    () => ({
      lines,
      count: lines.reduce((sum, line) => sum + line.quantity, 0),
      add,
      setQuantity,
      remove,
      clear,
    }),
    [lines, add, setQuantity, remove, clear],
  );
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartValue {
  const value = useContext(CartContext);
  if (!value) throw new Error('useCart must be used inside CartProvider.');
  return value;
}
