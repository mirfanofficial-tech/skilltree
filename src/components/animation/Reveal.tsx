import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { animation, motionTransition } from '@/config/animation';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { getMotionTag, type MotionTag } from './motionTags';

interface RevealProps {
  children: ReactNode;
  className?: string;
  as?: MotionTag;
  delay?: number;
  y?: number;
}

/** Fade-up-on-scroll wrapper. Reveals once and never blocks interaction. */
export function Reveal({ children, className, as = 'div', delay = 0, y = animation.offset.y }: RevealProps) {
  const reduced = useReducedMotion();
  const Component = getMotionTag(as);

  return (
    <Component
      className={className}
      initial={{ opacity: 0, y: reduced ? 0 : y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={motionTransition({ duration: reduced ? animation.duration.fast : animation.duration.base, delay: reduced ? 0 : delay })}
    >
      {children}
    </Component>
  );
}

/** Re-exported for call sites that only need a plain fade. */
export function FadeIn({ children, className, as = 'div', delay = 0 }: RevealProps) {
  const reduced = useReducedMotion();
  const Component = getMotionTag(as);

  return (
    <Component
      className={className}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={motionTransition({ duration: reduced ? animation.duration.fast : animation.duration.base, delay: reduced ? 0 : delay })}
    >
      {children}
    </Component>
  );
}

export { motion };
