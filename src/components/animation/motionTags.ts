import { motion } from 'framer-motion';

/** Small map so animation wrappers can keep semantic HTML tags. */
export const motionTags = {
  div: motion.div,
  section: motion.section,
  article: motion.article,
  ul: motion.ul,
  ol: motion.ol,
  li: motion.li,
  span: motion.span,
  p: motion.p,
} as const;

export type MotionTag = keyof typeof motionTags;

export function getMotionTag(tag: MotionTag) {
  return motionTags[tag] as typeof motion.div;
}
