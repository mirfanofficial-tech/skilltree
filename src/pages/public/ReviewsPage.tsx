import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink, Play } from 'lucide-react';
import { Reveal } from '@/components/animation/Reveal';
import { ReviewCard, ReviewStars, Reviewer } from '@/components/reviews/ReviewCard';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/Misc';
import { EmptyState, ErrorState, PageLoading } from '@/components/ui/States';
import { contentService } from '@/services/contentService';
import { errorMessage } from '@/services/errors';
import type { Review } from '@/types';
import { getEmbedUrl, getVideoThumbnail, isVideoFile } from '@/utils/video';

/** YouTube and Vimeo players load only after a click, which keeps the page light. */
function ReviewVideo({ review }: { review: Review }) {
  const [playing, setPlaying] = useState(false);
  const url = review.videoUrl ?? '';
  const title = `Video review by ${review.name}`;
  const frame = 'aspect-video w-full bg-ink-950';
  const embed = getEmbedUrl(url);

  if (isVideoFile(url)) {
    return <video src={url} controls preload="metadata" className={frame} aria-label={title} />;
  }
  if (!embed) {
    // Other sites (TikTok, Facebook, Instagram…) open in their own tab.
    return (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className={`${frame} flex flex-col items-center justify-center gap-2 text-sm font-semibold text-white`}
      >
        <ExternalLink className="h-8 w-8" aria-hidden="true" /> Watch video
      </a>
    );
  }
  if (playing) {
    return (
      <iframe
        src={`${embed}?autoplay=1`}
        title={title}
        className={frame}
        allow="autoplay; encrypted-media; picture-in-picture"
        allowFullScreen
      />
    );
  }
  const thumbnail = getVideoThumbnail(url);
  return (
    <button type="button" onClick={() => setPlaying(true)} className={`${frame} group relative block`} aria-label={`Play ${title}`}>
      {thumbnail && (
        <img
          src={thumbnail}
          alt=""
          loading="lazy"
          onError={(event) => (event.currentTarget.hidden = true)}
          className="absolute inset-0 h-full w-full object-cover opacity-80"
        />
      )}
      <span className="absolute left-1/2 top-1/2 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-ink-950 transition group-hover:scale-110 motion-reduce:transform-none">
        <Play className="h-6 w-6 fill-current" aria-hidden="true" />
      </span>
    </button>
  );
}

/** Customer reviews, managed from Admin → Reviews. */
export default function ReviewsPage() {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['content', 'reviews'],
    queryFn: () => contentService.list('reviews'),
  });
  const reviews = data ?? [];
  const videos = reviews.filter((review) => review.videoUrl);
  const written = reviews.filter((review) => !review.videoUrl && review.quote);

  return (
    <div className="container-page space-y-14 py-12 sm:py-16">
      <Reveal>
        <PageHeader
          eyebrow="Customer reviews"
          title="What our members say"
          description="Watch and read feedback from students and affiliates."
        />
      </Reveal>

      {isLoading ? (
        <PageLoading label="Loading reviews…" />
      ) : isError ? (
        <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} />
      ) : videos.length + written.length === 0 ? (
        <EmptyState title="No reviews yet" description="Check back soon." />
      ) : (
        <>
          {videos.length > 0 && (
            <section aria-labelledby="video-reviews" className="space-y-5">
              <h2 id="video-reviews" className="section-title">
                Video reviews
              </h2>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {videos.map((review) => (
                  <Card key={review.id} className="flex flex-col overflow-hidden">
                    <ReviewVideo review={review} />
                    <div className="flex flex-1 flex-col gap-3 p-5">
                      <ReviewStars rating={review.rating} />
                      {review.quote && (
                        <p className="flex-1 text-sm leading-relaxed text-ink-600 dark:text-ink-300">“{review.quote}”</p>
                      )}
                      <Reviewer review={review} />
                    </div>
                  </Card>
                ))}
              </div>
            </section>
          )}
          {written.length > 0 && (
            <section aria-labelledby="written-reviews" className="space-y-5">
              <h2 id="written-reviews" className="section-title">
                Written reviews
              </h2>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {written.map((review) => (
                  <ReviewCard key={review.id} review={review} />
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
