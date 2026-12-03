import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { motion } from 'framer-motion';
import clsx from 'clsx';
import { ArrowLeft, ArrowRight, Quote, Star } from 'lucide-react';
import { Reveal } from '@/components/animation/Reveal';
import { SectionReveal } from '@/components/animation/SectionReveal';
import { Card } from '@/components/ui/Card';
import { gradientFor, initials } from '@/utils/format';

interface Review {
  name: string;
  detail: string;
  quote: string;
}

const reviews: Review[] = [
  {
    name: 'Hira S.',
    detail: 'Digital Marketing Basics',
    quote:
      'I finally finished a course instead of collecting bookmarks. The package structure kept me moving from one lesson to the next.',
  },
  {
    name: 'Ali R.',
    detail: 'Affiliate partner',
    quote:
      'The affiliate side is refreshingly simple: share a package, earn on real sales and skip the team-building pressure.',
  },
  {
    name: 'Fatima N.',
    detail: 'Freelancing Essentials',
    quote:
      'Paying with JazzCash took a minute, and the lessons unlocked after approval. Clear and straightforward from start to finish.',
  },
  {
    name: 'Hamza T.',
    detail: 'Video Editing Starter',
    quote:
      'Short lessons, practical tasks and no fluff. I used the editing checklist on my first client project the same week.',
  },
  {
    name: 'Zainab M.',
    detail: 'Basic Bundle',
    quote:
      'The free previews helped me choose the right bundle before spending anything. More platforms should work this way.',
  },
  {
    name: 'Umar K.',
    detail: 'Design & Growth',
    quote:
      'Support replied with actual answers instead of canned responses, and the refund policy was easy to understand.',
  },
];

/** One carousel item: a single review on mobile, a group of 3 on desktop. */
function buildSlides(isDesktop: boolean): Review[][] {
  const size = isDesktop ? 3 : 1;
  const slides: Review[][] = [];
  for (let start = 0; start + size <= reviews.length; start++) {
    slides.push(reviews.slice(start, start + size));
  }
  return slides;
}

/** Student testimonials in a one-at-a-time carousel. */
export function ReviewsSection({ index }: { index: number }) {
  const reduced = useReducedMotion();
  const isDesktop = useMediaQuery('(min-width: 768px)');
  const slides = useMemo(() => buildSlides(isDesktop), [isDesktop]);
  const [slideIndex, setSlideIndex] = useState(0);
  const viewportRef = useRef<HTMLDivElement>(null);
  const [travel, setTravel] = useState(0);

  useLayoutEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const update = () => {
      const width = el.clientWidth;
      // Desktop shows a group of 3 cards; travel = one card width per slide.
      setTravel(isDesktop ? (width - 32) / 3 : width);
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [isDesktop]);

  useEffect(() => {
    if (reduced) return;
    const id = window.setInterval(() => {
      setSlideIndex((current) => (current + 1) % slides.length);
    }, 5000);
    return () => window.clearInterval(id);
  }, [reduced, slides.length]);

  const safeIndex = Math.min(slideIndex, Math.max(slides.length - 1, 0));

  const renderCard = (review: Review) => (
    <Card interactive className="flex h-full flex-col p-6">
      <div className="flex items-center justify-between">
        <div className="flex gap-0.5 text-amber-500" role="img" aria-label="Rated 5 out of 5 stars">
          {Array.from({ length: 5 }).map((_, star) => (
            <Star key={star} className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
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
            4.9 average rating
          </div>
        </Reveal>

        <div className="mt-10 overflow-hidden">
          <motion.div
            ref={viewportRef}
            className="relative w-full"
            animate={reduced ? undefined : { x: -slideIndex * travel }}
            transition={{ duration: reduced ? 0 : 0.55, ease: 'easeInOut' }}
          >
            <div className="flex w-full">
              {slides.map((group, i) => (
                <div key={i} className="w-full shrink-0">
                  <div className={clsx('grid gap-4', group.length > 1 && 'md:grid-cols-3')}>
                    {group.map((review) => (
                      <div key={review.name} className="h-full">
                        {renderCard(review)}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-4">
            <button
              type="button"
              onClick={() => setSlideIndex((slideIndex - 1 + slides.length) % slides.length)}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-ink-200 bg-white text-ink-700 shadow-card transition-colors duration-200 ease-out hover:border-brand-300 hover:text-brand-700 dark:border-ink-800 dark:bg-ink-900 dark:text-ink-200 dark:hover:border-brand-500/50"
              aria-label="Previous review"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            {slides.map((_, i) => (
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
              onClick={() => setSlideIndex((slideIndex + 1) % slides.length)}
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
