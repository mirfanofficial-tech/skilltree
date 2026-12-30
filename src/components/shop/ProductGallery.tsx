import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import clsx from 'clsx';
import { ChevronLeft, ChevronRight, Film, Package, Play } from 'lucide-react';
import { VideoPlayer } from '@/components/VideoPlayer';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import type { ProductImage } from '@/types';
import { getVideoThumbnail } from '@/utils/video';

type Slide = ProductImage & { video: boolean };

/** A photo shown whole inside its frame, or a placeholder when it is missing or will not load. */
function Picture({ url, alt, fit, className }: { url?: string; alt: string; fit: 'contain' | 'cover'; className?: string }) {
  const [broken, setBroken] = useState('');
  if (url && broken !== url) {
    return (
      <img
        src={url}
        alt={alt}
        draggable={false}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setBroken(url)}
        className={clsx('h-full w-full select-none', fit === 'contain' ? 'object-contain' : 'object-cover', className)}
      />
    );
  }
  return (
    <span role="img" aria-label={alt} className="flex h-full w-full items-center justify-center text-ink-400">
      <Package className="h-1/4 w-1/4 max-h-16 max-w-16" aria-hidden="true" />
    </span>
  );
}

/**
 * The product pictures: one big picture you can slide through (arrows, swipe or the arrow keys),
 * and a row of small pictures underneath to jump to any of them. Photos come first, then videos.
 */
export function ProductGallery({ name, images, videos }: { name: string; images: ProductImage[]; videos: ProductImage[] }) {
  const reduced = useReducedMotion();
  const slides: Slide[] = [...images.map((item) => ({ ...item, video: false })), ...videos.map((item) => ({ ...item, video: true }))];
  const [index, setIndex] = useState(0);
  const strip = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const last = slides.length - 1;
  const at = Math.min(index, Math.max(last, 0));

  const go = (next: number) => setIndex(last < 1 ? 0 : (next + slides.length) % slides.length);

  // Keep the chosen small picture in view when there are more than fit in the row.
  useEffect(() => {
    const row = strip.current;
    const button = row?.children[at] as HTMLElement | undefined;
    if (row && button) row.scrollTo({ left: button.offsetLeft - (row.clientWidth - button.clientWidth) / 2, behavior: reduced ? 'auto' : 'smooth' });
  }, [at, reduced]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowLeft') go(at - 1);
    else if (event.key === 'ArrowRight') go(at + 1);
    else return;
    event.preventDefault();
  };
  const onPointerDown = (event: PointerEvent) => {
    drag.current = { x: event.clientX, y: event.clientY };
  };
  const onPointerUp = (event: PointerEvent) => {
    const start = drag.current;
    drag.current = null;
    if (!start) return;
    const dx = event.clientX - start.x;
    // A clear sideways swipe changes the picture; a tap or an upward scroll does not.
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(event.clientY - start.y)) go(at + (dx < 0 ? 1 : -1));
  };

  if (slides.length === 0) {
    return (
      <div className="aspect-square w-full overflow-hidden rounded-3xl bg-ink-100 dark:bg-ink-800">
        <Picture alt={name} fit="contain" />
      </div>
    );
  }

  return (
    <div role="group" aria-roledescription="carousel" aria-label={`${name} pictures`} className="min-w-0">
      <div
        tabIndex={0}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => (drag.current = null)}
        className="group relative aspect-square w-full touch-pan-y overflow-hidden rounded-3xl border border-ink-200/70 bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:border-ink-800 dark:bg-ink-900"
      >
        <div
          className={clsx('flex h-full', !reduced && 'transition-transform duration-500 ease-out')}
          style={{ transform: `translateX(-${at * 100}%)` }}
        >
          {slides.map((slide, position) => (
            <div
              key={slide.key}
              role="group"
              aria-roledescription="slide"
              aria-label={`${position + 1} of ${slides.length}`}
              aria-hidden={position !== at}
              className="h-full w-full shrink-0 p-2 sm:p-4"
            >
              {slide.video ? (
                // Only the picture on show loads its player.
                position === at ? (
                  <VideoPlayer url={slide.url} title={`${name} video`} className="h-full w-full overflow-hidden rounded-2xl" />
                ) : null
              ) : (
                <Picture url={slide.url} alt={position === 0 ? name : `${name}, picture ${position + 1}`} fit="contain" />
              )}
            </div>
          ))}
        </div>

        {slides.length > 1 && (
          <>
            {(['previous', 'next'] as const).map((side) => (
              <button
                key={side}
                type="button"
                onClick={() => go(at + (side === 'next' ? 1 : -1))}
                aria-label={side === 'next' ? 'Next picture' : 'Previous picture'}
                className={clsx(
                  'absolute top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-ink-900 shadow-md ring-1 ring-ink-200 transition hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:bg-ink-900/90 dark:text-white dark:ring-ink-700',
                  'sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100',
                  side === 'next' ? 'right-3' : 'left-3',
                )}
              >
                {side === 'next' ? <ChevronRight className="h-5 w-5" aria-hidden="true" /> : <ChevronLeft className="h-5 w-5" aria-hidden="true" />}
              </button>
            ))}
            <span
              className="pointer-events-none absolute bottom-3 right-3 z-10 rounded-full bg-ink-950/60 px-2.5 py-1 text-xs font-medium text-white"
              aria-live="polite"
            >
              {at + 1} / {slides.length}
            </span>
          </>
        )}
      </div>

      {slides.length > 1 && (
        <div ref={strip} className="mt-3 flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Choose a picture">
          {slides.map((slide, position) => {
            const picture = slide.video ? getVideoThumbnail(slide.url) : slide.url;
            return (
              <button
                key={slide.key}
                type="button"
                role="tab"
                aria-selected={position === at}
                aria-label={slide.video ? `Show video ${position - images.length + 1}` : `Show picture ${position + 1}`}
                onClick={() => setIndex(position)}
                className={clsx(
                  'relative h-[4.5rem] w-[4.5rem] shrink-0 overflow-hidden rounded-xl border-2 bg-ink-100 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:bg-ink-800',
                  position === at ? 'border-brand-600' : 'border-transparent opacity-70 hover:opacity-100',
                )}
              >
                {slide.video && !picture ? (
                  <span className="flex h-full w-full items-center justify-center bg-ink-900 text-white">
                    <Film className="h-6 w-6" aria-hidden="true" />
                  </span>
                ) : (
                  <Picture url={picture ?? undefined} alt="" fit="cover" />
                )}
                {slide.video && picture && (
                  <span className="absolute inset-0 flex items-center justify-center bg-black/30 text-white">
                    <Play className="h-5 w-5" aria-hidden="true" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
