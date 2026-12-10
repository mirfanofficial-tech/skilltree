import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import clsx from 'clsx';
import { ArrowLeft, RotateCcw, Truck } from 'lucide-react';
import { ProductPhoto } from '@/components/shop/ProductPhoto';
import { Badge } from '@/components/ui/Badge';
import { Button, buttonClasses } from '@/components/ui/Button';
import { EmptyState, PageLoading } from '@/components/ui/States';
import { useCurrency } from '@/hooks/useCurrency';
import { productService } from '@/services/productService';
import { formatCurrency } from '@/utils/format';

export default function ProductPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const currency = useCurrency();
  const [selected, setSelected] = useState(0);
  const query = useQuery({ queryKey: ['products', slug], queryFn: () => productService.bySlug(slug) });

  if (query.isLoading) return <PageLoading label="Loading the product…" />;
  const product = query.data;
  if (!product) {
    return (
      <div className="container-page py-16">
        <EmptyState
          title="Product not found"
          description="It may have been removed or is no longer on sale."
          action={
            <Link to="/shop" className={buttonClasses('primary', 'md')}>
              Back to the shop
            </Link>
          }
        />
      </div>
    );
  }

  const photo = product.images[selected] ?? product.images[0];

  return (
    <div className="container-page py-10 sm:py-14">
      <Link to="/shop" className="inline-flex items-center gap-1 text-sm font-medium text-ink-500 hover:text-brand-700">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Shop
      </Link>

      <div className="mt-5 grid gap-8 lg:grid-cols-2">
        <div>
          <ProductPhoto url={photo?.url} alt={product.name} className="aspect-square w-full rounded-3xl" />
          {product.images.length > 1 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {product.images.map((image, index) => (
                <button
                  key={image.key}
                  type="button"
                  onClick={() => setSelected(index)}
                  aria-label={`Show photo ${index + 1}`}
                  aria-pressed={photo?.key === image.key}
                  className={clsx(
                    'overflow-hidden rounded-xl border-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600',
                    photo?.key === image.key ? 'border-brand-600' : 'border-transparent',
                  )}
                >
                  <ProductPhoto url={image.url} alt="" className="h-16 w-16" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div>
          {product.category && <Badge variant="brand">{product.category}</Badge>}
          <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight text-ink-950 dark:text-white">{product.name}</h1>
          <p className="mt-4 text-3xl font-bold text-ink-950 dark:text-white">{formatCurrency(product.price, currency)}</p>
          <p className="mt-2 flex items-center gap-2 text-sm text-ink-600 dark:text-ink-300">
            <Truck className="h-4 w-4" aria-hidden="true" />
            {product.deliveryFee > 0 ? `Delivery ${formatCurrency(product.deliveryFee, currency)} per order` : 'Free delivery'}
          </p>
          <div className="mt-3">
            {product.stock === 0 ? (
              <Badge variant="danger">Out of stock</Badge>
            ) : product.stock <= 5 ? (
              <Badge variant="warning">Only {product.stock} left</Badge>
            ) : (
              <Badge variant="success">In stock</Badge>
            )}
          </div>

          <div className="mt-6">
            {product.stock > 0 ? (
              <Link to={`/shop/${product.slug}/order`} className={buttonClasses('primary', 'lg')}>
                Order now
              </Link>
            ) : (
              <Button size="lg" disabled>
                Out of stock
              </Button>
            )}
          </div>

          {product.description && (
            <p className="mt-6 whitespace-pre-line text-sm leading-relaxed text-ink-600 dark:text-ink-300">{product.description}</p>
          )}

          {product.returnPolicy && (
            <section className="mt-6 rounded-2xl border border-ink-200/70 p-4 dark:border-ink-800">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-ink-950 dark:text-white">
                <RotateCcw className="h-4 w-4" aria-hidden="true" /> Returns
              </h2>
              <p className="mt-2 whitespace-pre-line text-sm text-ink-600 dark:text-ink-300">{product.returnPolicy}</p>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
