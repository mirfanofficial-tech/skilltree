import { Link } from 'react-router-dom';
import { ArrowRight, ShoppingCart, Trash2 } from 'lucide-react';
import { ProductPhoto } from '@/components/shop/ProductPhoto';
import { QuantityStepper } from '@/components/shop/QuantityStepper';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { InfoNote, PageHeader } from '@/components/ui/Misc';
import { EmptyState, ErrorState, PageLoading } from '@/components/ui/States';
import { MAX_PER_PRODUCT, useCart } from '@/context/CartContext';
import { useCartItems } from '@/hooks/useCartItems';
import { useCurrency } from '@/hooks/useCurrency';
import { errorMessage } from '@/services/errors';
import { formatCurrency } from '@/utils/format';

export default function CartPage() {
  const cart = useCart();
  const currency = useCurrency();
  const { items, gone, goods, delivery, total, isLoading, isError, error, refetch } = useCartItems();
  const money = (value: number) => formatCurrency(value, currency);

  if (isLoading) return <PageLoading label="Loading your cart…" />;
  if (isError) {
    return (
      <div className="container-page py-16">
        <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} />
      </div>
    );
  }

  const empty = items.length === 0 && gone.length === 0;
  return (
    <div className="container-page py-12 sm:py-16">
      <PageHeader eyebrow="Shop" title="Your cart" description="Check your items, then go to checkout. No account needed." />

      {empty ? (
        <div className="mt-8">
          <EmptyState
            icon={<ShoppingCart className="h-6 w-6" aria-hidden="true" />}
            title="Your cart is empty"
            description="Add some products and they will wait for you here."
            action={
              <Link to="/shop" className={buttonClasses('primary', 'md')}>
                Browse the shop
              </Link>
            }
          />
        </div>
      ) : (
        <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="space-y-3">
            {gone.length > 0 && (
              <InfoNote tone="warning">
                {gone.length === 1 ? 'One product in your cart is' : `${gone.length} products in your cart are`} no longer
                available.{' '}
                <button type="button" className="font-semibold underline" onClick={() => gone.forEach(cart.remove)}>
                  Remove {gone.length === 1 ? 'it' : 'them'}
                </button>
              </InfoNote>
            )}
            <ul className="space-y-3">
              {items.map(({ product, quantity }) => (
                <li key={product.id}>
                  <Card>
                    <CardBody className="flex flex-col gap-4 sm:flex-row sm:items-center">
                      <Link to={`/shop/${product.slug}`} className="shrink-0" aria-label={product.name}>
                        <ProductPhoto url={product.images[0]?.url} alt="" className="h-24 w-24 rounded-2xl" />
                      </Link>
                      <div className="min-w-0 flex-1">
                        <Link
                          to={`/shop/${product.slug}`}
                          className="line-clamp-2 font-display font-semibold text-ink-950 hover:text-brand-700 dark:text-white"
                        >
                          {product.name}
                        </Link>
                        <p className="mt-0.5 text-sm text-ink-500">{money(product.price)} each</p>
                        {product.stock <= 5 && <p className="mt-0.5 text-xs font-medium text-rose-600">Only {product.stock} left</p>}
                      </div>
                      <div className="flex items-center justify-between gap-4 sm:justify-end">
                        <QuantityStepper
                          value={quantity}
                          onChange={(next) => cart.setQuantity(product.id, next, Math.min(product.stock, MAX_PER_PRODUCT))}
                          max={Math.min(product.stock, MAX_PER_PRODUCT)}
                          label={product.name}
                          compact
                        />
                        <p className="w-24 text-right font-bold tabular-nums">{money(product.price * quantity)}</p>
                        <button
                          type="button"
                          onClick={() => cart.remove(product.id)}
                          aria-label={`Remove ${product.name}`}
                          className="rounded-full p-2 text-ink-400 hover:bg-rose-50 hover:text-rose-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </CardBody>
                  </Card>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap justify-between gap-3">
              <Link to="/shop" className={buttonClasses('ghost', 'sm')}>
                Keep shopping
              </Link>
              <Button type="button" variant="ghost" size="sm" onClick={cart.clear}>
                Empty the cart
              </Button>
            </div>
          </div>

          <Card className="h-fit lg:sticky lg:top-24">
            <CardHeader title="Order summary" />
            <CardBody className="space-y-4">
              <dl className="space-y-1 text-sm">
                <div className="flex justify-between">
                  <dt className="text-ink-500">Items</dt>
                  <dd>{money(goods)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-ink-500">Delivery</dt>
                  <dd>{delivery > 0 ? money(delivery) : 'Free'}</dd>
                </div>
                <div className="flex justify-between border-t border-ink-100 pt-2 text-base font-bold dark:border-ink-800">
                  <dt>Total</dt>
                  <dd>{money(total)}</dd>
                </div>
              </dl>
              {items.length > 1 && delivery > 0 && (
                <p className="text-xs text-ink-500">One parcel, so you pay the highest delivery charge once.</p>
              )}
              <Link
                to="/cart/checkout"
                aria-disabled={items.length === 0}
                className={buttonClasses('primary', 'lg', items.length === 0 ? 'pointer-events-none w-full opacity-60' : 'w-full')}
              >
                Checkout <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </CardBody>
          </Card>
        </div>
      )}
    </div>
  );
}
