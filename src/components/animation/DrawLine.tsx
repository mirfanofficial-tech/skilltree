import { useRef } from 'react';
import clsx from 'clsx';
import { motion, useInView } from 'framer-motion';
import { animation, motionTransition } from '@/config/animation';
import { useReducedMotion } from '@/hooks/useReducedMotion';

/** Decorative connector line that draws itself once when its section appears. */
export function DrawLine({
  className,
  axis = 'horizontal',
}: {
  className?: string;
  axis?: 'horizontal' | 'vertical';
}) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.4 });
  const reduced = useReducedMotion();
  const scaleKey = axis === 'horizontal' ? 'scaleX' : 'scaleY';

  return (
    <motion.div
      ref={ref}
      aria-hidden="true"
      className={clsx('bg-brand-200 dark:bg-brand-800', className)}
      initial={{ [scaleKey]: reduced || inView ? 1 : 0 }}
      animate={{ [scaleKey]: 1 }}
      transition={motionTransition({ duration: reduced ? 0 : animation.duration.slow })}
    />
  );
}
