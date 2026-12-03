import type { MotionProps, Transition, Variants } from 'framer-motion';

/**
 * Single source of truth for motion tuning. Durations stay in the 0.2–0.6s
 * range and every variant only animates opacity/transform so pages stay fast.
 */
const easeOut: [number, number, number, number] = [0.22, 1, 0.36, 1];
const easeSoft: [number, number, number, number] = [0.4, 0, 0.2, 1];

export const animation = {
  duration: {
    fast: 0.2,
    base: 0.3,
    hero: 0.45,
    page: 0.35,
    slow: 0.6,
    countUp: 1.1,
    smoothScroll: 1.05,
  },
  easing: {
    out: easeOut,
    soft: easeSoft,
  },
  spring: {
    stiffness: 260,
    damping: 26,
    mass: 0.8,
  },
  offset: {
    y: 24,
    ySmall: 12,
    sectionDown: 18,
    x: 16,
    stagger: 0.08,
  },
} as const;

export function motionTransition(overrides: Partial<Transition> = {}): Transition {
  return {
    duration: animation.duration.base,
    ease: animation.easing.out,
    ...overrides,
  };
}

export const fadeUpVariants: Variants = {
  hidden: { opacity: 0, y: animation.offset.y },
  visible: { opacity: 1, y: 0, transition: motionTransition() },
};

export const fadeVariants: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: motionTransition({ duration: animation.duration.fast }) },
};

export function createStaggerVariants(stagger: number = animation.offset.stagger, delayChildren = 0): Variants {
  return {
    hidden: {},
    visible: {
      transition: { staggerChildren: stagger, delayChildren },
    },
  };
}

export function createItemVariants(reduced: boolean, y: number = animation.offset.y): Variants {
  if (reduced) return fadeVariants;
  return {
    hidden: { opacity: 0, y },
    visible: {
      opacity: 1,
      y: 0,
      transition: motionTransition(),
    },
  };
}

/** Small hover/tap offsets shared by cards and other pressable surfaces. */
export const microInteraction = {
  lift: { y: -2 },
  press: { scale: 0.98 },
} as const;

/** PropTypes for a pressable element; returns nothing when motion is reduced. */
export function pressable(reduced: boolean): Pick<MotionProps, 'whileHover' | 'whileTap' | 'transition'> {
  if (reduced) return {};
  return {
    whileHover: microInteraction.lift,
    whileTap: microInteraction.press,
    transition: motionTransition({ duration: animation.duration.fast }),
  };
}

export const pageVariants = {
  hidden: (reduced: boolean, compact: boolean) => ({
    opacity: 0,
    y: reduced ? 0 : compact ? animation.offset.ySmall : animation.offset.y,
  }),
  visible: (reduced: boolean, _compact: boolean) => ({
    opacity: 1,
    y: 0,
    transition: motionTransition({ duration: reduced ? animation.duration.fast : animation.duration.page }),
  }),
  exit: (reduced: boolean, compact: boolean) => ({
    opacity: 0,
    y: reduced ? 0 : compact ? -animation.offset.ySmall : -animation.offset.y,
    transition: motionTransition({ duration: animation.duration.fast }),
  }),
};
