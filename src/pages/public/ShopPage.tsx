import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { Search } from 'lucide-react';
import { ProductPhoto } from '@/components/shop/ProductPhoto';
import { Badge } from '@/components/ui/Badge';
import { Card, CardBody } from '@/components/ui/Card';
import { Input, Select } from '@/components/ui/FormField';
import { PageHeader } from '@/components/ui/Misc';
import { CardSkeleton, EmptyState, ErrorState } from '@/components/ui/States';
import { useCurrency } from '@/hooks/useCurrency';
import { errorMessage } from '@/services/errors';
import { productService } from '@/services/productService';
import { formatCurrency } from '@/utils/format';

const SORTS = {
  newest: 'Newest first',
  low: 'Price: low to high',
  high: 'Price: high to low',
} as const;

export default function ShopPage() {
  const currency = useCurrency();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [sort, setSort] = useState<keyof typeof SORTS>('newest');
  const query = useQuery({ queryKey: ['products'], queryFn: productService.list });

  const products = useMemo(() => query.data ?? [], [query.data]);
  const categories = useMemo(
    () => {
      const order = new Map(products.filter((item) => item.category).map((item) => [item.category, item.categoryOrder]));
      return [...order.keys()].sort((a, b) => order.get(a)! - order.get(b)! || a.localeCompare(b));
    },
    [products],
  );
  const shown = useMemo(() => {
    const words = search.trim().toLowerCase();
    const found = products.filter(
      (item) =>
        (!category || item.category === category) &&
        (!words || `${item.name} ${item.category} ${item.description}`.toLowerCase().includes(words)),
    );
    if (sort !== 'newest') found.sort((a, b) => (sort === 'low' ? a.price - b.price : b.price - a.price));
    return found;
  }, [products, search, category, sort]);

  const chip = (active: boolean) =>
    clsx(
      'rounded-full border px-4 py-1.5 text-sm font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600',
      active
        ? 'border-brand-700 bg-brand-700 text-white'
        : 'border-ink-200 bg-white text-ink-700 hover:border-brand-600 dark:border-ink-700 dark:bg-ink-900 dark:text-ink-200',
    );

  return (
    <div className="container-page py-12 sm:py-16">
      <PageHeader eyebrow="Shop" title="Products" description="Browse our products. Prices are per item, plus delivery." />

      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" aria-hidden="true" />
          <Input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search products"
            aria-label="Search products"
            className="pl-10"
          />
        </div>
        <Select
          value={sort}
          onChange={(event) => setSort(event.target.value as keyof typeof SORTS)}
          aria-label="Sort products"
          className="sm:w-56"
        >
          {Object.entries(SORTS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </div>

      {categories.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Categories">
          {['', ...categories].map((name) => (
            <button
              key={name || 'all'}
              type="button"
              aria-pressed={category === name}
              onClick={() => setCategory(name)}
              className={chip(category === name)}
            >
              {name || 'All'}
            </button>
          ))}
        </div>
      )}

      <div className="mt-8" aria-busy={query.isLoading}>
        {query.isLoading ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((key) => (
              <CardSkeleton key={key} />
            ))}
          </div>
        ) : query.isError ? (
          <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
        ) : shown.length === 0 ? (
          <EmptyState
            title={products.length ? 'No matching products' : 'No products yet'}
            description={products.length ? 'Try another search or category.' : 'Please check back soon.'}
          />
        ) : (
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {shown.map((item) => (
              <li key={item.id}>
                <Card interactive className="group h-full overflow-hidden">
                  <Link to={`/shop/${item.slug}`} className="flex h-full flex-col">
                    <ProductPhoto url={item.images[0]?.url} alt={item.name} className="aspect-square w-full" />
                    <CardBody className="flex flex-1 flex-col p-4">
                      {item.category && <p className="text-xs font-semibold uppercase tracking-wide text-ink-500">{item.category}</p>}
                      <h2 className="mt-1 line-clamp-2 font-display text-base font-semibold text-ink-950 group-hover:text-brand-700 dark:text-white">
                        {item.name}
                      </h2>
                      <div className="mt-auto pt-3">
                        <p className="text-lg font-bold text-ink-950 dark:text-white">{formatCurrency(item.price, currency)}</p>
                        <p className="text-xs text-ink-500 dark:text-ink-400">
                          {item.deliveryFee > 0 ? `+ ${formatCurrency(item.deliveryFee, currency)} delivery` : 'Free delivery'}
                        </p>
                        {item.stock === 0 && (
                          <span className="mt-2 inline-block">
                            <Badge variant="danger">Out of stock</Badge>
                          </span>
                        )}
                      </div>
                    </CardBody>
                  </Link>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
