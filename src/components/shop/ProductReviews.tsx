import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { StarRating } from '@/components/shop/StarRating';
import { productService } from '@/services/productService';
import { formatDate } from '@/utils/format';

/** What buyers said about a product. Only people whose order arrived can write one. */
export function ProductReviews({ slug, rating, count }: { slug: string; rating: number; count: number }) {
  const query = useQuery({ queryKey: ['products', slug, 'reviews'], queryFn: () => productService.reviews(slug) });
  const reviews = query.data ?? [];

  return (
    <section aria-labelledby="product-reviews" className="mt-14 border-t border-ink-200/70 pt-8 dark:border-ink-800">
      <h2 id="product-reviews" className="font-display text-2xl font-semibold text-ink-950 dark:text-white">
        Customer reviews
      </h2>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
        <StarRating value={rating} size="md" />
        <p className="text-sm text-ink-600 dark:text-ink-300">
          {count > 0 ? `${rating.toFixed(1)} out of 5, from ${count} ${count === 1 ? 'review' : 'reviews'}` : 'No reviews yet'}
        </p>
      </div>
      <p className="mt-1 text-sm text-ink-500">
        Bought this? When your order arrives, <Link to="/track-order" className="font-medium text-brand-700 underline">track it</Link> and
        rate it.
      </p>

      {reviews.length > 0 && (
        <ul className="mt-6 grid gap-4 md:grid-cols-2">
          {reviews.map((review) => (
            <li key={review.id} className="rounded-2xl border border-ink-200/70 p-4 dark:border-ink-800">
              <div className="flex items-center justify-between gap-3">
                <StarRating value={review.rating} />
                <time dateTime={review.createdAt} className="text-xs text-ink-400">
                  {formatDate(review.createdAt)}
                </time>
              </div>
              {review.comment && <p className="mt-2 whitespace-pre-line text-sm text-ink-700 dark:text-ink-200">{review.comment}</p>}
              <p className="mt-2 text-xs font-medium text-ink-500">{review.reviewer}, verified buyer</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
