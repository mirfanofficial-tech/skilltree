import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { BadgeCheck } from 'lucide-react';
import { StarRating } from '@/components/shop/StarRating';
import { Button } from '@/components/ui/Button';
import { productService } from '@/services/productService';
import { formatDate } from '@/utils/format';

const FIRST_PAGE = 6;

/** What people said about a product, with a summary of how many gave each star. */
export function ProductReviews({ slug, rating, count }: { slug: string; rating: number; count: number }) {
  const query = useQuery({ queryKey: ['products', slug, 'reviews'], queryFn: () => productService.reviews(slug) });
  const reviews = query.data ?? [];
  const [all, setAll] = useState(false);
  const shown = all ? reviews : reviews.slice(0, FIRST_PAGE);
  const perStar = [5, 4, 3, 2, 1].map((star) => ({ star, total: reviews.filter((item) => item.rating === star).length }));

  return (
    <section aria-labelledby="product-reviews">
      <h2 id="product-reviews" className="font-display text-2xl font-semibold text-ink-950 dark:text-white">
        Customer reviews
      </h2>

      <div className="mt-4 grid gap-6 sm:grid-cols-[14rem_1fr] sm:items-center">
        <div>
          <p className="font-display text-5xl font-semibold text-ink-950 dark:text-white">{count > 0 ? rating.toFixed(1) : '–'}</p>
          <StarRating value={rating} size="md" className="mt-2" />
          <p className="mt-1 text-sm text-ink-600 dark:text-ink-300">
            {count > 0 ? `Based on ${count} ${count === 1 ? 'review' : 'reviews'}` : 'No reviews yet'}
          </p>
        </div>
        {reviews.length > 0 && (
          <ul className="space-y-1.5" aria-label="Reviews by number of stars">
            {perStar.map(({ star, total }) => (
              <li key={star} className="flex items-center gap-3 text-sm text-ink-600 dark:text-ink-300">
                <span className="w-10 shrink-0">{star} star</span>
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-ink-100 dark:bg-ink-800">
                  <span className="block h-full rounded-full bg-amber-400" style={{ width: `${(total / reviews.length) * 100}%` }} />
                </span>
                <span className="w-6 shrink-0 text-right tabular-nums">{total}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <p className="mt-4 text-sm text-ink-500">
        Bought this? When your order arrives, <Link to="/track-order" className="font-medium text-brand-700 underline">track it</Link> and
        rate it.
      </p>

      {reviews.length > 0 && (
        <>
          <ul className="mt-6 grid gap-4 md:grid-cols-2">
            {shown.map((review) => (
              <li key={review.id} className="rounded-2xl border border-ink-200/70 p-4 dark:border-ink-800">
                <div className="flex items-center justify-between gap-3">
                  <StarRating value={review.rating} />
                  <time dateTime={review.createdAt} className="text-xs text-ink-400">
                    {formatDate(review.createdAt)}
                  </time>
                </div>
                {review.comment && <p className="mt-2 whitespace-pre-line text-sm text-ink-700 dark:text-ink-200">{review.comment}</p>}
                <p className="mt-3 flex items-center gap-1.5 text-xs font-medium text-ink-500">
                  {review.reviewer}
                  {review.verified && (
                    <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                      <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" /> Verified buyer
                    </span>
                  )}
                </p>
              </li>
            ))}
          </ul>
          {reviews.length > FIRST_PAGE && (
            <div className="mt-5 text-center">
              <Button variant="outline" onClick={() => setAll((value) => !value)}>
                {all ? 'Show fewer reviews' : `Show all ${reviews.length} reviews`}
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
