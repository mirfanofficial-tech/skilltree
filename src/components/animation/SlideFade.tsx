import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { animation, motionTransition } from '@/config/animation';
import { useReducedMotion } from '@/hooks/useReducedMotion';

/** Horizontal slide used for checkout step/payment-method changes. */
export function SlideFade({
  children,
  className,
  direction = 1,
}: {
  children: ReactNode;
  className?: string;
  direction?: 1 | -1;
}) {
  const reduced = useReducedMotion();

  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, x: reduced ? 0 : animation.offset.x * direction }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: reduced ? 0 : -animation.offset.x * direction }}
      transition={motionTransition({ duration: reduced ? animation.duration.fast : animation.duration.base })}
    >
      {children}
    </motion.div>
  );
}
