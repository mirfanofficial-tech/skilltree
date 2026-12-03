import type { ReactNode } from 'react';
import { createItemVariants, createStaggerVariants } from '@/config/animation';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { getMotionTag, type MotionTag } from './motionTags';

interface StaggerProps {
  children: ReactNode;
  className?: string;
  as?: MotionTag;
  stagger?: number;
  delay?: number;
  amount?: number;
}

interface StaggerItemProps {
  children: ReactNode;
  className?: string;
  as?: MotionTag;
  y?: number;
}

/** Parent that reveals its children in sequence when scrolled into view. */
export function Stagger({
  children,
  className,
  as = 'div',
  stagger,
  delay = 0,
  amount = 0.1,
}: StaggerProps) {
  const reduced = useReducedMotion();
  const Component = getMotionTag(as);

  return (
    <Component
      className={className}
      variants={createStaggerVariants(stagger, reduced ? 0 : delay)}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount }}
    >
      {children}
    </Component>
  );
}

/** Child of <Stagger>. Also works standalone with inherited variants. */
export function StaggerItem({ children, className, as = 'div', y }: StaggerItemProps) {
  const reduced = useReducedMotion();
  const Component = getMotionTag(as);

  return (
    <Component className={className} variants={createItemVariants(reduced, y)}>
      {children}
    </Component>
  );
}
