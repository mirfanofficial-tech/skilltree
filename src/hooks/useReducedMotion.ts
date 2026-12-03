import { useReducedMotion as useFramerReducedMotion } from 'framer-motion';

/** Boolean wrapper around Framer Motion's media-query hook. */
export function useReducedMotion(): boolean {
  return Boolean(useFramerReducedMotion());
}
