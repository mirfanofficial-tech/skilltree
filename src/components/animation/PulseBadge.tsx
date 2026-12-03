import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { useReducedMotion } from '@/hooks/useReducedMotion';

/** One subtle pulse for the recommended/featured package badge — never looping. */
export function PulseBadge({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion();

  return (
    <motion.span
      className="inline-flex"
      initial={{ scale: 1 }}
      animate={reduced ? undefined : { scale: [1, 1.08, 1] }}
      transition={{ duration: 0.6, times: [0, 0.5, 1], ease: 'easeOut' }}
    >
      {children}
    </motion.span>
  );
}
