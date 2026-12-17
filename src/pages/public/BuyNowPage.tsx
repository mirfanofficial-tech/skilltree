/** Old order links, /shop/<product>/order: put the product in the cart and go to checkout. */
import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, Navigate, useParams } from 'react-router-dom';
import { buttonClasses } from '@/components/ui/Button';
import { EmptyState, PageLoading } from '@/components/ui/States';
import { MAX_PER_PRODUCT, useCart } from '@/context/CartContext';
import { productService } from '@/services/productService';

export default function BuyNowPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const cart = useCart();
  const query = useQuery({ queryKey: ['products', slug], queryFn: () => productService.bySlug(slug) });
  const product = query.data;
  const inCart = cart.lines.some((line) => line.productId === product?.id);

  useEffect(() => {
    if (product && product.stock > 0 && !inCart) cart.add(product.id, 1, Math.min(product.stock, MAX_PER_PRODUCT));
  }, [product, inCart, cart]);

  if (query.isLoading) return <PageLoading label="Preparing your order…" />;
  if (!product || product.stock === 0) {
    return (
      <div className="container-page py-16">
        <EmptyState
          title={product ? 'Out of stock' : 'Product not found'}
          description={product ? 'This product cannot be ordered right now.' : 'It may no longer be on sale.'}
          action={
            <Link to="/shop" className={buttonClasses('primary', 'md')}>
              Back to the shop
            </Link>
          }
        />
      </div>
    );
  }
  return inCart ? <Navigate to="/cart/checkout" replace /> : <PageLoading label="Preparing your order…" />;
}
