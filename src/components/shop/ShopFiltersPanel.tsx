import type { ReactNode } from 'react';
import { RotateCcw } from 'lucide-react';
import { StarRating } from '@/components/shop/StarRating';
import { Button } from '@/components/ui/Button';
import { Checkbox, Input } from '@/components/ui/FormField';
import { NO_FILTERS, RATING_OPTIONS, SOLD_OPTIONS, activeFilters, type ShopFilters } from '@/utils/shopFilters';

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={title} className="border-t border-ink-100 pt-4 dark:border-ink-800">
      <h3 className="mb-2.5 text-sm font-semibold text-ink-950 dark:text-white">{title}</h3>
      {children}
    </div>
  );
}

function Radio({
  name,
  checked,
  onChange,
  children,
}: {
  name: string;
  checked: boolean;
  onChange: () => void;
  children: ReactNode;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2.5 rounded-lg px-1 py-1 text-sm text-ink-700 hover:bg-ink-50 dark:text-ink-200 dark:hover:bg-ink-800/60">
      <input type="radio" name={name} checked={checked} onChange={onChange} className="h-4 w-4 accent-brand-700" />
      {children}
    </label>
  );
}

export interface CategoryOption {
  name: string;
  count: number;
}

/** The shop's filter sidebar: categories, price, rating, sales and availability. */
export function ShopFiltersPanel({
  filters,
  onChange,
  categories,
  currency,
  priceRange,
}: {
  filters: ShopFilters;
  onChange: (next: ShopFilters) => void;
  categories: CategoryOption[];
  currency: string;
  priceRange: [number, number] | null;
}) {
  const set = (changes: Partial<ShopFilters>) => onChange({ ...filters, ...changes });
  const active = activeFilters(filters);
  const toggle = (name: string) =>
    set({
      categories: filters.categories.includes(name)
        ? filters.categories.filter((item) => item !== name)
        : [...filters.categories, name],
    });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-base font-semibold text-ink-950 dark:text-white">Filters</h2>
        {active > 0 && (
          <Button type="button" variant="ghost" size="sm" onClick={() => onChange(NO_FILTERS)}>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Clear all
          </Button>
        )}
      </div>

      {categories.length > 0 && (
        <Group title="Category">
          <div className="max-h-60 space-y-0.5 overflow-y-auto pr-1">
            {categories.map((item) => (
              <div key={item.name} className="flex items-center justify-between gap-2 rounded-lg px-1 py-1 hover:bg-ink-50 dark:hover:bg-ink-800/60">
                <Checkbox
                  label={item.name}
                  checked={filters.categories.includes(item.name)}
                  onChange={() => toggle(item.name)}
                />
                <span className="text-xs text-ink-400">{item.count}</span>
              </div>
            ))}
          </div>
        </Group>
      )}

      <Group title={`Price (${currency})`}>
        <div className="flex items-center gap-2">
          <Input
            type="number"
            inputMode="numeric"
            min={0}
            value={filters.min}
            onChange={(event) => set({ min: event.target.value })}
            placeholder={priceRange ? String(Math.floor(priceRange[0])) : 'Min'}
            aria-label="Lowest price"
          />
          <span className="text-ink-400" aria-hidden="true">
            –
          </span>
          <Input
            type="number"
            inputMode="numeric"
            min={0}
            value={filters.max}
            onChange={(event) => set({ max: event.target.value })}
            placeholder={priceRange ? String(Math.ceil(priceRange[1])) : 'Max'}
            aria-label="Highest price"
          />
        </div>
      </Group>

      <Group title="Customer reviews">
        {RATING_OPTIONS.map((option) => (
          <Radio key={option.value} name="shop-rating" checked={filters.rating === option.value} onChange={() => set({ rating: option.value })}>
            {option.value ? (
              <span className="flex items-center gap-2">
                <StarRating value={option.value} />
                <span className="text-xs">& up</span>
              </span>
            ) : (
              option.label
            )}
          </Radio>
        ))}
      </Group>

      <Group title="Sales">
        {SOLD_OPTIONS.map((option) => (
          <Radio key={option.value} name="shop-sold" checked={filters.sold === option.value} onChange={() => set({ sold: option.value })}>
            {option.label}
          </Radio>
        ))}
      </Group>

      <Group title="Availability">
        <Checkbox label="In stock only" checked={filters.inStock} onChange={(event) => set({ inStock: event.target.checked })} />
      </Group>
    </div>
  );
}
