import clsx from 'clsx';
import { Quote, Star } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import type { Review } from '@/types';
import { gradientFor, initials } from '@/utils/format';

export function ReviewStars({ rating }: { rating: number }) {
  return (
    <div className="flex gap-0.5 text-amber-500" role="img" aria-label={`Rated ${rating} out of 5 stars`}>
      {Array.from({ length: 5 }).map((_, star) => (
        <Star key={star} className={clsx('h-3.5 w-3.5', star < rating && 'fill-current')} aria-hidden="true" />
      ))}
    </div>
  );
}

export function Reviewer({ review }: { review: Review }) {
  return (
    <div className="flex items-center gap-3 border-t border-ink-100 pt-4 dark:border-ink-800">
      <span
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-xs font-bold text-white ${gradientFor(review.name)}`}
        aria-hidden="true"
      >
        {initials(review.name)}
      </span>
      <div>
        <p className="text-sm font-semibold text-ink-950 dark:text-white">{review.name}</p>
        <p className="text-xs text-ink-500 dark:text-ink-400">{review.detail}</p>
      </div>
    </div>
  );
}

export function ReviewCard({ review }: { review: Review }) {
  return (
    <Card interactive className="flex h-full flex-col p-6">
      <div className="flex items-center justify-between">
        <ReviewStars rating={review.rating} />
        <Quote className="h-6 w-6 text-brand-200 dark:text-brand-900" aria-hidden="true" />
      </div>
      <p className="mt-4 flex-1 text-sm leading-relaxed text-ink-600 dark:text-ink-300">“{review.quote}”</p>
      <div className="mt-5">
        <Reviewer review={review} />
      </div>
    </Card>
  );
}
