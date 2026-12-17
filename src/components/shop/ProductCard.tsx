import { Link } from 'react-router-dom';
import { Flame, Truck } from 'lucide-react';
import { AddToCart } from '@/components/shop/AddToCart';
import { ProductPhoto } from '@/components/shop/ProductPhoto';
import { StarRating } from '@/components/shop/StarRating';
import { useCurrency } from '@/hooks/useCurrency';
import type { Product } from '@/types';
import { formatCurrency } from '@/utils/format';

/** Sold this many or more earns the Best seller badge. */
export const BEST_SELLER = 50;

export function ProductCard({ product }: { product: Product }) {
  const currency = useCurrency();
  const [cover, second] = product.images;
  const out = product.stock === 0;
  const link = `/shop/${product.slug}`;

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-3xl border border-ink-200/70 bg-white shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-ink-900/10 motion-reduce:transform-none dark:border-ink-800 dark:bg-ink-900">
      <Link
        to={link}
        aria-label={product.name}
        tabIndex={-1}
        className="relative block aspect-square overflow-hidden bg-ink-100 dark:bg-ink-800"
      >
        <ProductPhoto
          url={cover?.url}
          alt=""
          className="absolute inset-0 h-full w-full transition duration-500 group-hover:scale-105 motion-reduce:transition-none"
        />
        {second && (
          <ProductPhoto
            url={second.url}
            alt=""
            className="absolute inset-0 h-full w-full opacity-0 transition duration-500 group-hover:opacity-100 motion-reduce:transition-none"
          />
        )}
        <span className="absolute left-3 top-3 flex flex-col items-start gap-1.5">
          {product.sold >= BEST_SELLER && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-1 text-[11px] font-bold text-ink-950 shadow">
              <Flame className="h-3 w-3" aria-hidden="true" /> Best seller
            </span>
          )}
          {!out && product.stock <= 5 && (
            <span className="rounded-full bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white shadow">
              Only {product.stock} left
            </span>
          )}
        </span>
        {product.deliveryFee === 0 && !out && (
          <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-brand-800 shadow dark:bg-ink-950/90 dark:text-brand-200">
            <Truck className="h-3 w-3" aria-hidden="true" /> Free delivery
          </span>
        )}
        {out && (
          <span className="absolute inset-0 flex items-center justify-center bg-white/65 backdrop-blur-[1px] dark:bg-ink-950/65">
            <span className="rounded-full bg-ink-950 px-4 py-1.5 text-sm font-semibold text-white">Out of stock</span>
          </span>
        )}
      </Link>

      <div className="flex flex-1 flex-col p-4">
        {product.category && (
          <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-700 dark:text-brand-300">{product.category}</p>
        )}
        <h2 className="mt-1 line-clamp-2 min-h-[2.75rem] font-display text-[0.95rem] font-semibold leading-snug text-ink-950 dark:text-white">
          <Link to={link} className="hover:text-brand-700 focus:outline-none focus-visible:underline dark:hover:text-brand-300">
            {product.name}
          </Link>
        </h2>

        <div className="mt-2 flex items-center justify-between gap-2">
          <StarRating value={product.rating} count={product.reviewCount} />
        </div>

        <div className="mt-3 flex items-end justify-between gap-2">
          <p className="text-xl font-bold tracking-tight text-ink-950 dark:text-white">{formatCurrency(product.price, currency)}</p>
          {product.sold > 0 && (
            <p className="pb-0.5 text-xs font-medium text-ink-500 dark:text-ink-400">{product.sold.toLocaleString()} sold</p>
          )}
        </div>
        <p className="mt-0.5 text-xs text-ink-500 dark:text-ink-400">
          {product.deliveryFee > 0 ? `+ ${formatCurrency(product.deliveryFee, currency)} delivery` : 'No delivery charge'}
        </p>

        <div className="mt-auto pt-4">
          <AddToCart product={product} size="sm" compact />
        </div>
      </div>
    </article>
  );
}
