import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { motion } from 'framer-motion';
import clsx from 'clsx';
import { ArrowLeft, ArrowRight, Quote, Star } from 'lucide-react';
import { Reveal } from '@/components/animation/Reveal';
import { SectionReveal } from '@/components/animation/SectionReveal';
import { Card } from '@/components/ui/Card';
import { contentService } from '@/services/contentService';
import type { Review } from '@/types';
import { gradientFor, initials } from '@/utils/format';

/** Student testimonials in a carousel: one card on mobile, three on desktop. */
export function ReviewsSection({ index }: { index: number }) {
  const reduced = useReducedMotion();
  const isDesktop = useMediaQuery('(min-width: 768px)');
  const { data: reviews = [] } = useQuery({
    queryKey: ['content', 'reviews'],
    queryFn: () => contentService.list('reviews'),
  });
  const visible = isDesktop ? 3 : 1;
  /** Number of positions the row of cards can rest at. */
  const positions = Math.max(reviews.length - visible + 1, 1);
  const [slideIndex, setSlideIndex] = useState(0);

  useEffect(() => {
    if (reduced || positions < 2) return;
    const id = window.setInterval(() => {
      setSlideIndex((current) => (current + 1) % positions);
    }, 5000);
    return () => window.clearInterval(id);
  }, [reduced, positions]);

  // Managed from Admin → Reviews; the section is left out when there is nothing to show.
  if (reviews.length === 0) return null;

  const safeIndex = Math.min(slideIndex, positions - 1);
  const average = reviews.reduce((total, review) => total + review.rating, 0) / reviews.length;

  const renderCard = (review: Review) => (
    <Card interactive className="flex h-full flex-col p-6">
      <div className="flex items-center justify-between">
        <div className="flex gap-0.5 text-amber-500" role="img" aria-label={`Rated ${review.rating} out of 5 stars`}>
          {Array.from({ length: 5 }).map((_, star) => (
            <Star key={star} className={clsx('h-3.5 w-3.5', star < review.rating && 'fill-current')} aria-hidden="true" />
          ))}
        </div>
        <Quote className="h-6 w-6 text-brand-200 dark:text-brand-900" aria-hidden="true" />
      </div>
      <p className="mt-4 flex-1 text-sm leading-relaxed text-ink-600 dark:text-ink-300">
        “{review.quote}”
      </p>
      <div className="mt-5 flex items-center gap-3 border-t border-ink-100 pt-4 dark:border-ink-800">
        <span
          className={`flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br text-xs font-bold text-white ${gradientFor(review.name)}`}
          aria-hidden="true"
        >
          {initials(review.name)}
        </span>
        <div>
          <p className="text-sm font-semibold text-ink-950 dark:text-white">{review.name}</p>
          <p className="text-xs text-ink-500 dark:text-ink-400">{review.detail}</p>
        </div>
      </div>
    </Card>
  );

  return (
    <SectionReveal
      index={index}
      id="reviews"
      aria-labelledby="reviews-heading"
      className="scroll-mt-24 border-y border-ink-200/60 bg-canvas-soft py-20 dark:border-ink-800 dark:bg-ink-900/40"
    >
      <div className="container-page">
        <Reveal className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <p className="eyebrow">Student reviews</p>
            <h2 id="reviews-heading" className="section-title mt-4">
              Learners who put the work in
            </h2>
            <p className="section-lead mt-3 max-w-xl">
              Feedback from students and affiliates who have used a package, a preview or a payout.
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-full border border-ink-200/70 bg-white/70 px-4 py-2 text-xs font-semibold text-ink-700 shadow-sm dark:border-ink-800 dark:bg-ink-900 dark:text-ink-200">
            <span className="flex gap-0.5 text-amber-500" aria-hidden="true">
              {Array.from({ length: 5 }).map((_, star) => (
                <Star key={star} className="h-3.5 w-3.5 fill-current" />
              ))}
            </span>
            {average.toFixed(1)} average rating
          </div>
        </Reveal>

        <div className="mt-10">
          <div className="overflow-hidden">
            {/* The row shifts by one card plus the gap for each position. */}
            <motion.div
              className="-mr-4 flex"
              animate={{ x: `-${(safeIndex * 100) / visible}%` }}
              transition={{ duration: reduced ? 0 : 0.55, ease: 'easeInOut' }}
            >
              {reviews.map((review) => (
                <div key={review.id} className="w-full shrink-0 pr-4 md:w-1/3">
                  {renderCard(review)}
                </div>
              ))}
            </motion.div>
          </div>
          <div className={clsx('mt-8 flex items-center justify-center gap-4 pb-1', positions < 2 && 'hidden')}>
            <button
              type="button"
              onClick={() => setSlideIndex((safeIndex - 1 + positions) % positions)}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-ink-200 bg-white text-ink-700 shadow-card transition-colors duration-200 ease-out hover:border-brand-300 hover:text-brand-700 dark:border-ink-800 dark:bg-ink-900 dark:text-ink-200 dark:hover:border-brand-500/50"
              aria-label="Previous review"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            {Array.from({ length: positions }, (_, i) => (
              <motion.div
                key={i}
                className={clsx(
                  'w-2 h-2 rounded-full bg-ink-200 dark:bg-ink-800 hover:bg-brand-600 transition-colors duration-200 ease-out',
                  reduced && 'w-1.5 h-1.5',
                )}
                whileHover={{ scale: 1.25 }}
                onClick={() => setSlideIndex(i)}
                role="button"
                tabIndex={0}
                aria-label={`Go to review ${i + 1}`}
                aria-current={i === safeIndex}
              />
            ))}
            <button
              type="button"
              onClick={() => setSlideIndex((safeIndex + 1) % positions)}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-ink-200 bg-white text-ink-700 shadow-card transition-colors duration-200 ease-out hover:border-brand-300 hover:text-brand-700 dark:border-ink-800 dark:bg-ink-900 dark:text-ink-200 dark:hover:border-brand-500/50"
              aria-label="Next review"
            >
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </SectionReveal>
  );
}
