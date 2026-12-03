import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, useMotionValue, useSpring } from 'framer-motion';
import { animation } from '@/config/animation';
import { useReducedMotion } from '@/hooks/useReducedMotion';

type CursorState = 'idle' | 'hover' | 'view';

/** Decorative dot/ring cursor for public pages only; never used in dashboards. */
export function CustomCursor() {
  const reduced = useReducedMotion();
  const [enabled, setEnabled] = useState(false);
  const [visible, setVisible] = useState(false);
  const [state, setState] = useState<CursorState>('idle');

  const x = useMotionValue(-100);
  const y = useMotionValue(-100);
  const ringX = useSpring(x, animation.spring);
  const ringY = useSpring(y, animation.spring);

  useEffect(() => {
    if (reduced) {
      setEnabled(false);
      return undefined;
    }
    const media = window.matchMedia('(hover: hover) and (pointer: fine)');
    const sync = () => setEnabled(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, [reduced]);

  useEffect(() => {
    if (!enabled) return undefined;

    const onMove = (event: PointerEvent) => {
      x.set(event.clientX);
      y.set(event.clientY);
      setVisible(true);

      const target = event.target instanceof Element ? event.target : null;
      const viewTarget = target?.closest('[data-cursor="view"]');
      const interactiveTarget = target?.closest('a, button, [role="button"], input, select, textarea, [data-cursor]');
      setState(viewTarget ? 'view' : interactiveTarget ? 'hover' : 'idle');
    };
    const onLeave = () => setVisible(false);

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('blur', onLeave);
    document.addEventListener('pointerleave', onLeave);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('blur', onLeave);
      document.removeEventListener('pointerleave', onLeave);
    };
  }, [enabled, x, y]);

  if (!enabled) return null;

  return createPortal(
    <>
      <motion.div
        aria-hidden="true"
        className="pointer-events-none fixed left-0 top-0 z-[9999] -ml-[3px] -mt-[3px] h-1.5 w-1.5 rounded-full bg-brand-600 shadow-sm"
        style={{ x, y }}
        animate={{ opacity: visible && state === 'idle' ? 0.9 : 0, scale: state === 'idle' ? 1 : 0 }}
        transition={{ duration: animation.duration.fast }}
      />
      <motion.div
        aria-hidden="true"
        className="pointer-events-none fixed left-0 top-0 z-[9999] -ml-4 -mt-4 flex h-8 w-8 items-center justify-center rounded-full border border-brand-500/60 bg-brand-500/10 backdrop-blur-sm"
        style={{ x: ringX, y: ringY }}
        animate={{
          opacity: visible ? 1 : 0,
          scale: state === 'view' ? 1.65 : state === 'hover' ? 1.35 : 1,
        }}
        transition={{ type: 'spring', ...animation.spring }}
      >
        {state === 'view' && (
          <span className="text-[9px] font-semibold uppercase tracking-wide text-brand-700 dark:text-brand-200">
            View
          </span>
        )}
      </motion.div>
    </>,
    document.body,
  );
}
