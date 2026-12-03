import type { ReactNode } from 'react';
import { motion, type HTMLMotionProps } from 'framer-motion';
import { animation, motionTransition } from '@/config/animation';
import { useReducedMotion } from '@/hooks/useReducedMotion';

interface SectionRevealProps extends HTMLMotionProps<'section'> {
  children: ReactNode;
  /** Alternates the entrance direction when direction is omitted. */
  index?: number;
  direction?: 'up' | 'down';
}

/**
 * Subtle section-level entrance. Sections alternate between sliding up and
 * settling down, once per view, using only opacity/transform.
 */
export function SectionReveal({
  children,
  index = 0,
  direction,
  className,
  initial,
  whileInView,
  viewport,
  transition,
  ...rest
}: SectionRevealProps) {
  const reduced = useReducedMotion();
  const resolved = direction ?? (index % 2 === 0 ? 'up' : 'down');
  const distance = reduced ? 0 : resolved === 'up' ? animation.offset.y : -animation.offset.sectionDown;

  return (
    <motion.section
      {...rest}
      className={className}
      initial={initial ?? { opacity: 0, y: distance }}
      whileInView={
        whileInView ?? {
          opacity: 1,
          y: 0,
        }
      }
      viewport={viewport ?? { once: true, amount: 0.08 }}
      transition={transition ?? motionTransition({ duration: reduced ? animation.duration.fast : animation.duration.base })}
    >
      {children}
    </motion.section>
  );
}
