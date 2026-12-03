import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { animation, motionTransition } from '@/config/animation';
import { useReducedMotion } from '@/hooks/useReducedMotion';

/** Short route fade/slide. Dashboard routes use a smaller offset. */
export function PageTransition({ children, compact = false }: { children: ReactNode; compact?: boolean }) {
  const reduced = useReducedMotion();
  const distance = reduced ? 0 : compact ? animation.offset.ySmall : animation.offset.y;

  return (
    <motion.div
      initial={{ opacity: 0, y: distance }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -distance }}
      transition={motionTransition({ duration: reduced ? animation.duration.fast : animation.duration.page })}
    >
      {children}
    </motion.div>
  );
}
