import { useEffect, useRef, useState } from 'react';
import { useInView } from 'framer-motion';
import { animation } from '@/config/animation';
import { useReducedMotion } from './useReducedMotion';

interface CountUpOptions {
  duration?: number;
  start?: number;
}

/** Counts to `target` once when the rendered element scrolls into view. */
export function useCountUp(target: number, { duration = animation.duration.countUp, start = 0 }: CountUpOptions = {}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.4 });
  const reduced = useReducedMotion();
  const [value, setValue] = useState(start);
  // Once the real number has been shown we never rewind it to zero.
  const settled = useRef(false);

  useEffect(() => {
    if (reduced) {
      setValue(target);
      return undefined;
    }
    if (settled.current) return undefined;
    if (!inView) {
      // Safety net: if the observer never reports (background tab, Lenis-driven
      // scrolling, older browsers) still land on the real number. The social
      // proof copy must never be left showing a zero.
      const timer = window.setTimeout(() => {
        settled.current = true;
        setValue(target);
      }, 1200);
      return () => window.clearTimeout(timer);
    }

    let frame = 0;
    const startedAt = performance.now();
    const from = start;
    const delta = target - from;

    const tick = (now: number) => {
      const progress = Math.min((now - startedAt) / (duration * 1000), 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(from + delta * eased);
      if (progress < 1) {
        frame = requestAnimationFrame(tick);
      } else {
        settled.current = true;
      }
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [inView, target, duration, start, reduced]);

  return { ref, value };
}
