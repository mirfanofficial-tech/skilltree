import { useState } from 'react';
import { Seo } from '@/components/Seo';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import clsx from 'clsx';
import { ArrowLeft, Check, Film, Play, RotateCcw, ShoppingCart } from 'lucide-react';
import { useAddToCart } from '@/components/shop/AddToCart';
import { ProductPhoto } from '@/components/shop/ProductPhoto';
import { QuantityStepper } from '@/components/shop/QuantityStepper';
import { StarRating } from '@/components/shop/StarRating';
import { Badge } from '@/components/ui/Badge';
import { Button, buttonClasses } from '@/components/ui/Button';
import { EmptyState, PageLoading } from '@/components/ui/States';
import { ProductReviews } from '@/components/shop/ProductReviews';
import { RichText } from '@/components/ui/RichText';
import { VideoPlayer } from '@/components/VideoPlayer';
import { useCurrency } from '@/hooks/useCurrency';
import { productService } from '@/services/productService';
import { formatCurrency } from '@/utils/format';
import { plainText } from '@/utils/richText';
import { getVideoThumbnail } from '@/utils/video';

export default function ProductPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const currency = useCurrency();
  const navigate = useNavigate();
  const [selected, setSelected] = useState(0);
  const query = useQuery({ queryKey: ['products', slug], queryFn: () => productService.bySlug(slug) });
  const buying = useAddToCart(query.data ?? { id: '', name: '', stock: 0 });

  if (query.isLoading) return <PageLoading label="Loading the product…" />;
  const product = query.data;
  if (!product) {
    return (
      <div className="container-page py-16">
        <Seo title="Product not found | SkillsTree" noindex />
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

  // Photos first, then videos, in one row of thumbnails.
  const media = [
    ...product.images.map((item) => ({ ...item, video: false })),
    ...product.videos.map((item) => ({ ...item, video: true })),
  ];
  const current = media[selected] ?? media[0];

  return (
    <div className="container-page py-10 sm:py-14">
      <Seo
        title={`${product.name} | SkillsTree`}
        description={plainText(product.description)}
        path={`/shop/${product.slug}`}
        image={product.images[0]?.url}
        type="product"
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'Product',
          name: product.name,
          description: plainText(product.description),
          ...(product.images.length ? { image: product.images.map((item) => item.url) } : {}),
          ...(product.reviewCount
            ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: product.rating, reviewCount: product.reviewCount } }
            : {}),
          offers: {
            '@type': 'Offer',
            price: product.price.toFixed(2),
            priceCurrency: currency,
            availability: product.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
            url: `https://skillstree.online/shop/${product.slug}`,
          },
        }}
      />
      <Link to="/shop" className="inline-flex items-center gap-1 text-sm font-medium text-ink-500 hover:text-brand-700">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Shop
      </Link>

      <div className="mt-5 grid gap-8 lg:grid-cols-2">
        <div>
          {current?.video ? (
            <VideoPlayer url={current.url} title={`${product.name} video`} className="overflow-hidden rounded-3xl" />
          ) : (
            <ProductPhoto url={current?.url} alt={product.name} className="aspect-square w-full rounded-3xl" />
          )}
          {media.length > 1 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {media.map((item, index) => {
                const picture = item.video ? getVideoThumbnail(item.url) : item.url;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setSelected(index)}
                    aria-label={item.video ? `Play video ${index - product.images.length + 1}` : `Show photo ${index + 1}`}
                    aria-pressed={current?.key === item.key}
                    className={clsx(
                      'relative overflow-hidden rounded-xl border-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600',
                      current?.key === item.key ? 'border-brand-600' : 'border-transparent',
                    )}
                  >
                    {item.video && !picture ? (
                      <span className="flex h-16 w-16 items-center justify-center bg-ink-900 text-white">
                        <Film className="h-6 w-6" aria-hidden="true" />
                      </span>
                    ) : (
                      <ProductPhoto url={picture ?? undefined} alt="" className="h-16 w-16" />
                    )}
                    {item.video && picture && (
                      <span className="absolute inset-0 flex items-center justify-center bg-black/30 text-white">
                        <Play className="h-5 w-5" aria-hidden="true" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div>
          {product.category && <Badge variant="brand">{product.category}</Badge>}
          <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight text-ink-950 dark:text-white">{product.name}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
            <StarRating value={product.rating} count={product.reviewCount} size="md" />
            {product.sold > 0 && <span className="text-sm text-ink-500">{product.sold.toLocaleString()} sold</span>}
          </div>
          <p className="mt-4 text-3xl font-bold text-ink-950 dark:text-white">{formatCurrency(product.price, currency)}</p>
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
              <div className="flex flex-wrap items-center gap-3">
                <QuantityStepper value={buying.quantity} onChange={buying.setQuantity} max={buying.most} label={product.name} />
                <Button type="button" size="lg" onClick={() => buying.addToCart()} aria-live="polite">
                  {buying.added ? (
                    <>
                      <Check className="h-4 w-4" aria-hidden="true" /> Added
                    </>
                  ) : (
                    <>
                      <ShoppingCart className="h-4 w-4" aria-hidden="true" /> Add to cart
                    </>
                  )}
                </Button>
                <Button
                  type="button"
                  size="lg"
                  variant="secondary"
                  onClick={() => {
                    if (buying.inCart >= buying.most || buying.addToCart(true)) navigate('/cart/checkout');
                  }}
                >
                  Buy now
                </Button>
                {buying.inCart > 0 && (
                  <Link to="/cart" className="text-sm font-medium text-brand-700 underline">
                    {buying.inCart} in your cart
                  </Link>
                )}
              </div>
            ) : (
              <Button size="lg" disabled>
                Out of stock
              </Button>
            )}
          </div>

          {product.description && (
            <RichText html={product.description} className="mt-6 text-sm text-ink-600 dark:text-ink-300" />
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

      <ProductReviews slug={product.slug} rating={product.rating} count={product.reviewCount} />
    </div>
  );
}
