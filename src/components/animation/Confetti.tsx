import { motion } from 'framer-motion';
import { useReducedMotion } from '@/hooks/useReducedMotion';

const colors = ['#6366f1', '#10b981', '#f59e0b'];
const pieces = Array.from({ length: 14 }, (_, index) => {
  const angle = (index / 14) * Math.PI * 2;
  return {
    id: index,
    x: Math.cos(angle) * (44 + (index % 3) * 10),
    y: Math.sin(angle) * (38 + (index % 4) * 8) + 18,
    rotate: 120 + index * 27,
    color: colors[index % colors.length],
    delay: (index % 5) * 0.02,
  };
});

/** Very short, one-time confetti burst. Disabled for reduced motion. */
export function Confetti() {
  const reduced = useReducedMotion();
  if (reduced) return null;

  return (
    <div className="pointer-events-none absolute -inset-14 overflow-hidden" aria-hidden="true">
      {pieces.map((piece) => (
        <motion.span
          key={piece.id}
          className="absolute left-1/2 top-1/2 h-1.5 w-1.5 rounded-sm"
          style={{ backgroundColor: piece.color }}
          initial={{ opacity: 0, x: 0, y: 0, scale: 0.6, rotate: 0 }}
          animate={{
            opacity: [0, 1, 0],
            x: [0, piece.x],
            y: [0, piece.y, piece.y + 26],
            scale: [0.6, 1, 0.8],
            rotate: [0, piece.rotate],
          }}
          transition={{ duration: 0.85, delay: piece.delay, ease: 'easeOut' }}
        />
      ))}
    </div>
  );
}
