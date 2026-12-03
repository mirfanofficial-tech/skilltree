import clsx from 'clsx';
import { motion } from 'framer-motion';
import { animation, motionTransition } from '@/config/animation';
import { useReducedMotion } from '@/hooks/useReducedMotion';

export interface HeadlineSegment {
  text: string;
  className?: string;
}

/** Staged word-by-word reveal used by the home hero headline. */
export function WordReveal({ segments, className }: { segments: HeadlineSegment[]; className?: string }) {
  const reduced = useReducedMotion();
  let wordIndex = 0;

  return (
    <span className={className}>
      {segments.map((segment, segmentIndex) =>
        segment.text.split(' ').map((word, wordPosition) => {
          const delay = wordIndex++ * 0.06;
          return (
            <motion.span
              key={`${segmentIndex}-${wordPosition}`}
              className={clsx('inline-block', segment.className)}
              initial={{ opacity: 0, y: reduced ? 0 : 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={motionTransition({
                duration: reduced ? animation.duration.fast : animation.duration.hero,
                delay: reduced ? 0 : delay,
              })}
            >
              {word}
              {'\u00A0'}
            </motion.span>
          );
        }),
      )}
    </span>
  );
}
