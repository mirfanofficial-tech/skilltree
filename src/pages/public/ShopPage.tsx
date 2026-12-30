import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { ProductCard } from '@/components/shop/ProductCard';
import { ShopFiltersPanel } from '@/components/shop/ShopFiltersPanel';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/FormField';
import { PageHeader } from '@/components/ui/Misc';
import { CardSkeleton, EmptyState, ErrorState } from '@/components/ui/States';
import { useCurrency } from '@/hooks/useCurrency';
import { errorMessage } from '@/services/errors';
import { productService } from '@/services/productService';
import { plainText } from '@/utils/richText';
import { NO_FILTERS, activeFilters, matchesFilters, type ShopFilters } from '@/utils/shopFilters';

const SORTS = {
  newest: 'Newest first',
  selling: 'Best selling',
  rated: 'Top rated',
  low: 'Price: low to high',
  high: 'Price: high to low',
} as const;
type Sort = keyof typeof SORTS;

export default function ShopPage() {
  const currency = useCurrency();
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<ShopFilters>(NO_FILTERS);
  const [sort, setSort] = useState<Sort>('newest');
  const [panel, setPanel] = useState(false);
  const query = useQuery({ queryKey: ['products'], queryFn: productService.list });

  const products = useMemo(() => query.data ?? [], [query.data]);
  const words = search.trim().toLowerCase();
  const searched = useMemo(
    () => products.filter((item) => !words || `${item.name} ${item.category} ${plainText(item.description)}`.toLowerCase().includes(words)),
    [products, words],
  );

  // Category counts follow the search, so a number is what the shopper will get.
  const categories = useMemo(() => {
    const found = new Map<string, { order: number; count: number }>();
    for (const item of searched) {
      if (!item.category) continue;
      const entry = found.get(item.category) ?? { order: item.categoryOrder, count: 0 };
      entry.count += 1;
      found.set(item.category, entry);
    }
    return [...found]
      .sort(([a, x], [b, y]) => x.order - y.order || a.localeCompare(b))
      .map(([name, entry]) => ({ name, count: entry.count }));
  }, [searched]);

  const priceRange = useMemo<[number, number] | null>(
    () => (products.length ? [Math.min(...products.map((item) => item.price)), Math.max(...products.map((item) => item.price))] : null),
    [products],
  );

  const shown = useMemo(() => {
    const found = searched.filter((item) => matchesFilters(item, filters));
    const order: Record<Sort, ((a: (typeof found)[number], b: (typeof found)[number]) => number) | null> = {
      newest: null,
      selling: (a, b) => b.sold - a.sold || b.rating - a.rating,
      rated: (a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount,
      low: (a, b) => a.price - b.price,
      high: (a, b) => b.price - a.price,
    };
    const compare = order[sort];
    return compare ? [...found].sort(compare) : found;
  }, [searched, filters, sort]);

  const active = activeFilters(filters);
  const sidebar = (
    <ShopFiltersPanel filters={filters} onChange={setFilters} categories={categories} currency={currency} priceRange={priceRange} />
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
        <Select value={sort} onChange={(event) => setSort(event.target.value as Sort)} aria-label="Sort products" className="sm:w-56">
          {Object.entries(SORTS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
        <Button
          type="button"
          variant="outline"
          className="lg:hidden"
          aria-expanded={panel}
          aria-controls="shop-filters"
          onClick={() => setPanel((open) => !open)}
        >
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" /> Filters{active > 0 ? ` (${active})` : ''}
        </Button>
      </div>

      <div className="mt-6 grid gap-8 lg:grid-cols-[17rem_minmax(0,1fr)]">
        {/* On phones the filters open as a panel under the search box. */}
        <aside
          id="shop-filters"
          aria-label="Filter products"
          className={clsx(
            'rounded-3xl border border-ink-200/70 bg-white p-5 dark:border-ink-800 dark:bg-ink-900 lg:sticky lg:top-24 lg:block lg:self-start',
            panel ? 'block' : 'hidden',
          )}
        >
          <div className="mb-3 flex justify-end lg:hidden">
            <button
              type="button"
              onClick={() => setPanel(false)}
              className="inline-flex items-center gap-1 text-xs font-medium text-ink-500 hover:text-ink-900 dark:hover:text-white"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" /> Close
            </button>
          </div>
          {sidebar}
        </aside>

        <div aria-busy={query.isLoading}>
          {query.isLoading ? (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {[1, 2, 3].map((key) => (
                <CardSkeleton key={key} />
              ))}
            </div>
          ) : query.isError ? (
            <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
          ) : shown.length === 0 ? (
            <EmptyState
              title={products.length ? 'No matching products' : 'No products yet'}
              description={products.length ? 'Try another search, or clear some filters.' : 'Please check back soon.'}
              action={
                active > 0 ? (
                  <Button type="button" variant="outline" onClick={() => setFilters(NO_FILTERS)}>
                    Clear filters
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <>
              <p className="mb-4 text-sm text-ink-500 dark:text-ink-400" aria-live="polite">
                Showing {shown.length} of {products.length} {products.length === 1 ? 'product' : 'products'}
              </p>
              <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {shown.map((item) => (
                  <li key={item.id}>
                    <ProductCard product={item} />
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
