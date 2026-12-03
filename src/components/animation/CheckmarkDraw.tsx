import { motion } from 'framer-motion';
import { useReducedMotion } from '@/hooks/useReducedMotion';

/** Single-stroke checkmark used for completion and checkout success. */
export function CheckmarkDraw({
  className = 'h-9 w-9',
  strokeWidth = 2.5,
}: {
  className?: string;
  strokeWidth?: number;
}) {
  const reduced = useReducedMotion();

  return (
    <motion.svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
      initial={{ opacity: reduced ? 1 : 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: animationDuration(reduced) }}
    >
      <motion.path
        d="M20 6 9 17l-5-5"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: reduced ? 1 : 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: reduced ? 0 : 0.5, ease: 'easeOut' }}
      />
    </motion.svg>
  );
}

function animationDuration(reduced: boolean) {
  return reduced ? 0 : 0.15;
}
