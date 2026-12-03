import { useEffect } from 'react';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { animation } from '@/config/animation';
import { useReducedMotion } from '@/hooks/useReducedMotion';

let activeLenis: Lenis | null = null;

/** Instantly returns to the top of a route, with or without Lenis running. */
export function scrollToTop() {
  if (activeLenis) activeLenis.scrollTo(0, { immediate: true });
  else window.scrollTo(0, 0);
}

/** Scrolls to an in-page anchor, accounting for the sticky header. */
export function scrollToHash(hash: string) {
  const id = decodeURIComponent(hash.replace(/^#/, ''));
  const element = id ? document.getElementById(id) : null;
  if (!element) return;
  if (activeLenis) activeLenis.scrollTo(element, { offset: -80 });
  else element.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/** Mounted only by the public SiteLayout; dashboards keep native scrolling. */
export function SmoothScroll() {
  const reduced = useReducedMotion();

  useEffect(() => {
    if (reduced) return undefined;

    const lenis = new Lenis({
      duration: animation.duration.smoothScroll,
      easing: (t) => 1 - Math.pow(1 - t, 3),
      smoothWheel: true,
      anchors: true,
    });
    activeLenis = lenis;

    let frame = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      frame = requestAnimationFrame(raf);
    };
    frame = requestAnimationFrame(raf);

    return () => {
      cancelAnimationFrame(frame);
      lenis.destroy();
      activeLenis = null;
    };
  }, [reduced]);

  return null;
}
