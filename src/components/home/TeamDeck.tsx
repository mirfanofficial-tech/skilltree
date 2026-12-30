/**
 * Team cards that behave like a deck: tied to the scroll position they are
 * dealt into a pile, fan out, then spread to their places. Each card flips to
 * show the trainer's bio.
 */
import { useLayoutEffect, useRef, useState } from 'react';
import { motion, useScroll, useSpring, useTransform, type MotionValue } from 'framer-motion';
import { RotateCw } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import type { TeamMember } from '@/types';
import { gradientFor, initials } from '@/utils/format';

/** Beyond two rows of four a single pile stops reading as a deck. */
const MAX_DECK = 8;
/** Scroll progress at which the pile is complete, fanned out, and held. */
const DEALT = 0.35;
const FANNED = 0.55;
const HELD = 0.65;

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const mix = (from: number, to: number, amount: number) => from + (to - from) * amount;
const ease = (value: number) => 1 - (1 - value) ** 3;

type Offset = { x: number; y: number };

function FlipCard({ member }: { member: TeamMember }) {
  const reduced = useReducedMotion();
  const [flipped, setFlipped] = useState(false);
  const face =
    'flex flex-col items-center justify-center rounded-[1.75rem] border p-6 text-center shadow-card [backface-visibility:hidden] [grid-area:1/1]';

  return (
    <div
      className="group relative h-full [perspective:1200px]"
      onPointerEnter={(event) => event.pointerType === 'mouse' && setFlipped(true)}
      onPointerLeave={(event) => event.pointerType === 'mouse' && setFlipped(false)}
    >
      <motion.div
        className="grid aspect-[3/4] h-full min-h-[20rem] [transform-style:preserve-3d]"
        initial={false}
        animate={{ rotateY: flipped ? 180 : 0 }}
        transition={{ duration: reduced ? 0 : 0.7, ease: [0.22, 1, 0.36, 1] }}
      >
        {member.photo ? (
          // With a picture the whole front is the photo; the name sits on a dark fade at the bottom.
          <div className={`${face} relative overflow-hidden border-ink-200/70 bg-ink-100 !p-0 dark:border-ink-800 dark:bg-ink-900`}>
            <img
              src={member.photo}
              alt={member.name}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              className="absolute inset-0 h-full w-full object-cover object-top"
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink-950/90 via-ink-950/60 to-transparent px-5 pb-5 pt-16 text-left">
              <h3 className="font-display text-lg font-semibold tracking-tight text-white">{member.name}</h3>
              <p className="mt-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-200">{member.role}</p>
            </div>
            <RotateCw className="absolute right-4 top-4 h-4 w-4 rounded-full bg-ink-950/50 p-0.5 text-white" aria-hidden="true" />
          </div>
        ) : (
          <div className={`${face} border-ink-200/70 bg-white dark:border-ink-800 dark:bg-ink-900`}>
            <span
              className={`flex h-24 w-24 items-center justify-center rounded-[1.75rem] bg-gradient-to-br font-display text-2xl font-bold text-white shadow-inner ${gradientFor(member.name)}`}
              aria-hidden="true"
            >
              {initials(member.name)}
            </span>
            <h3 className="mt-6 font-display text-lg font-semibold tracking-tight text-ink-950 dark:text-white">
              {member.name}
            </h3>
            <p className="mt-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-700 dark:text-brand-300">
              {member.role}
            </p>
            <RotateCw className="mt-6 h-4 w-4 text-ink-400" aria-hidden="true" />
          </div>
        )}
        <div className={`${face} border-ink-800 bg-ink-950 text-white [transform:rotateY(180deg)]`}>
          <p className="font-display text-base font-semibold">{member.name}</p>
          <p className="mt-3 text-sm leading-relaxed text-ink-200">{member.bio}</p>
          <div className="mt-5 flex flex-wrap justify-center gap-1.5">
            {member.tags.map((tag) => (
              <Badge key={tag} variant="neutral">
                {tag}
              </Badge>
            ))}
          </div>
        </div>
      </motion.div>
      {/* Touch and keyboard flip with a press; the mouse flips on hover. */}
      <button
        type="button"
        className="absolute inset-0 z-10 rounded-[1.75rem] focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600"
        aria-pressed={flipped}
        aria-label={`More about ${member.name}`}
        onClick={(event) => {
          if ((event.nativeEvent as PointerEvent).pointerType !== 'mouse') setFlipped((value) => !value);
        }}
        onBlur={() => setFlipped(false)}
      />
    </div>
  );
}

function DeckCard({
  member,
  position,
  count,
  offset,
  progress,
}: {
  member: TeamMember;
  position: number;
  count: number;
  offset: Offset;
  progress: MotionValue<number>;
}) {
  /** -1 for the leftmost card of the fan, 1 for the rightmost. */
  const side = count > 1 ? (position / (count - 1)) * 2 - 1 : 0;
  const dealt = (p: number) => ease(clamp((p - (position / count) * DEALT * 0.6) / (DEALT * 0.4)));
  const fan = (p: number) => ease(clamp((p - DEALT) / (FANNED - DEALT)));
  const spread = (p: number) => ease(clamp((p - HELD) / (1 - HELD)));

  const x = useTransform(progress, (p) => mix(offset.x + side * 110 * fan(p), 0, spread(p)));
  const y = useTransform(progress, (p) =>
    mix(offset.y + mix(220, 0, dealt(p)) + side * side * 36 * fan(p), 0, spread(p)),
  );
  const rotate = useTransform(progress, (p) =>
    mix(mix(mix(side * 28, (position % 2 ? 3 : -3), dealt(p)), side * 16, fan(p)), 0, spread(p)),
  );
  const scale = useTransform(progress, (p) => mix(0.9, 1, spread(p)));
  const opacity = useTransform(progress, dealt);

  return (
    <motion.li data-deck-card className="relative" style={{ x, y, rotate, scale, opacity, zIndex: position }}>
      <FlipCard member={member} />
    </motion.li>
  );
}

export function TeamDeck({ team }: { team: TeamMember[] }) {
  const grid = useRef<HTMLUListElement>(null);
  const reduced = useReducedMotion();
  const wide = useMediaQuery('(min-width: 640px)');
  const deck = wide && !reduced && team.length > 1 && team.length <= MAX_DECK;
  const [offsets, setOffsets] = useState<Offset[]>([]);
  const { scrollYProgress } = useScroll({ target: grid, offset: ['start 95%', 'start 20%'] });
  const progress = useSpring(scrollYProgress, { stiffness: 90, damping: 22, restDelta: 0.001 });

  // How far each card sits from the middle of the grid, where the pile forms.
  useLayoutEffect(() => {
    const element = grid.current;
    if (!element || !deck) return;
    const measure = () => {
      setOffsets(
        [...element.querySelectorAll<HTMLElement>('[data-deck-card]')].map((card) => ({
          x: element.clientWidth / 2 - (card.offsetLeft + card.offsetWidth / 2),
          y: element.clientHeight / 2 - (card.offsetTop + card.offsetHeight / 2),
        })),
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [deck, team.length]);

  return (
    <ul ref={grid} className="relative mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {team.map((member, position) =>
        deck ? (
          <DeckCard
            key={member.id}
            member={member}
            position={position}
            count={team.length}
            offset={offsets[position] ?? { x: 0, y: 0 }}
            progress={progress}
          />
        ) : (
          <motion.li
            key={member.id}
            initial={reduced ? false : { opacity: 0, y: 48, rotate: position % 2 ? 4 : -4 }}
            whileInView={{ opacity: 1, y: 0, rotate: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          >
            <FlipCard member={member} />
          </motion.li>
        ),
      )}
    </ul>
  );
}
