/**
 * "How it works" as a process: on large screens the panel stays pinned while
 * the steps slide sideways and a progress line draws; elsewhere the steps form
 * a vertical timeline whose line draws as you scroll.
 */
import { useLayoutEffect, useRef, useState } from 'react';
import { motion, useMotionValueEvent, useScroll, useSpring, useTransform } from 'framer-motion';
import clsx from 'clsx';
import { CircleDollarSign, PlayCircle, Target, type LucideIcon } from 'lucide-react';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useReducedMotion } from '@/hooks/useReducedMotion';

type Step = { icon: LucideIcon; title: string; text: string };

const STEPS: Step[] = [
  {
    icon: Target,
    title: 'Pick your package',
    text: 'Compare what is included, the price and the commission rate. Choose the bundle that matches what you want to learn.',
  },
  {
    icon: PlayCircle,
    title: 'Learn by doing',
    text: 'Watch the lessons, try the free previews and build along. Everything you unlock stays in your student dashboard.',
  },
  {
    icon: CircleDollarSign,
    title: 'Share what helped',
    text: 'Use your referral link to share a package. You earn one-level commission on actual package sales — never on recruitment.',
  },
];

const number = (index: number) => String(index + 1).padStart(2, '0');

function Heading() {
  return (
    <div className="relative flex flex-col gap-2 lg:flex-row lg:items-end lg:justify-between lg:gap-10">
      <div>
        <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-accent-300">
          How it works
        </span>
        <h2 id="how-heading" className="mt-3 font-display text-[2rem] font-semibold leading-[1.05] tracking-tight sm:text-[2.6rem]">
          Three steps, no hidden levels
        </h2>
      </div>
      <p className="max-w-sm text-[15px] leading-relaxed text-ink-300">
        A simple path from your first lesson to sharing a package with someone else.
      </p>
    </div>
  );
}

function OneLevelNote() {
  return (
    <div className="relative rounded-2xl border border-accent-300/25 bg-accent-300/10 px-5 py-3 text-sm leading-relaxed text-accent-50">
      <strong className="font-semibold text-accent-200">One level, always.</strong> Affiliate commission is paid only on
      package purchases made through your referral link. Inviting people to join does not pay a commission, and there
      are no downstream tiers.
    </div>
  );
}

function Glow() {
  return (
    <>
      <div className="dot-grid pointer-events-none absolute -right-10 -top-10 h-72 w-72 text-white/[0.07]" aria-hidden="true" />
      <div
        className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-brand-500/30 blur-[90px]"
        aria-hidden="true"
      />
    </>
  );
}

function PinnedProcess() {
  const section = useRef<HTMLDivElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLOListElement>(null);
  /** How far the row of steps has to slide to show the last one. */
  const [travel, setTravel] = useState(0);
  const [active, setActive] = useState(0);

  const { scrollYProgress } = useScroll({ target: section, offset: ['start 88px', 'end end'] });
  const progress = useSpring(scrollYProgress, { stiffness: 120, damping: 28, restDelta: 0.001 });
  // A short rest at both ends so the first and last steps can be read.
  const x = useTransform(progress, [0.08, 0.92], [0, -travel]);
  const line = useTransform(progress, [0.08, 0.92], [0.04, 1]);

  useMotionValueEvent(progress, 'change', (value) => {
    const share = Math.min(1, Math.max(0, (value - 0.08) / 0.84));
    setActive(Math.round(share * (STEPS.length - 1)));
  });

  useLayoutEffect(() => {
    const box = viewport.current;
    const row = track.current;
    if (!box || !row) return;
    const measure = () => setTravel(Math.max(0, row.scrollWidth - box.clientWidth));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  return (
    // Extra height is the scroll distance spent while the panel stays pinned.
    <div ref={section} style={{ height: `calc(100vh + ${Math.round(travel * 1.6)}px)` }}>
      <div className="sticky top-[88px] flex h-[calc(100vh-104px)] max-h-[46rem] flex-col justify-between gap-5 overflow-hidden rounded-[2.5rem] bg-brand-950 px-10 py-8 text-white lg:px-14">
        <Glow />
        <Heading />

        <div ref={viewport} className="relative min-h-0 flex-1 overflow-hidden">
          <motion.ol ref={track} style={{ x }} className="flex h-full w-max gap-5">
            {STEPS.map((step, index) => (
              <li
                key={step.title}
                // 62% of the visible width, so the next step peeks in from the side.
                style={{ width: 'min(40rem, 62vw)' }}
                className={clsx(
                  'flex shrink-0 items-center gap-8 rounded-3xl border p-8 transition-colors duration-500',
                  index === active ? 'border-accent-300/50 bg-white/[0.09]' : 'border-white/10 bg-white/[0.03]',
                )}
              >
                <span
                  className={clsx(
                    'font-display text-[7rem] font-semibold leading-none transition-colors duration-500',
                    index === active ? 'text-accent-300' : 'text-white/10',
                  )}
                  aria-hidden="true"
                >
                  {number(index)}
                </span>
                <div>
                  <step.icon className="h-7 w-7 text-accent-300" aria-hidden="true" />
                  <h3 className="mt-4 font-display text-2xl font-semibold tracking-tight">{step.title}</h3>
                  <p className="mt-3 text-[15px] leading-relaxed text-ink-300">{step.text}</p>
                </div>
              </li>
            ))}
          </motion.ol>
        </div>

        <div className="relative" aria-hidden="true">
          <div className="h-0.5 rounded-full bg-white/10">
            <motion.div style={{ scaleX: line }} className="h-full origin-left rounded-full bg-accent-300" />
          </div>
          <div className="mt-2 flex justify-between text-[11px] font-semibold uppercase tracking-[0.16em]">
            {STEPS.map((step, index) => (
              <span key={step.title} className={index <= active ? 'text-accent-300' : 'text-white/35'}>
                {number(index)} {step.title}
              </span>
            ))}
          </div>
        </div>

        <OneLevelNote />
      </div>
    </div>
  );
}

function TimelineProcess() {
  const list = useRef<HTMLOListElement>(null);
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: list, offset: ['start 80%', 'end 60%'] });
  const line = useSpring(scrollYProgress, { stiffness: 120, damping: 28 });

  return (
    <div className="relative overflow-hidden rounded-[2.5rem] bg-brand-950 px-5 py-12 text-white sm:px-10">
      <Glow />
      <Heading />
      <ol ref={list} className="relative mt-10 space-y-5">
        <span className="absolute bottom-0 left-5 top-0 w-0.5 bg-white/10" aria-hidden="true" />
        <motion.span
          className="absolute bottom-0 left-5 top-0 w-0.5 origin-top bg-accent-300"
          style={{ scaleY: reduced ? 1 : line }}
          aria-hidden="true"
        />
        {STEPS.map((step, index) => (
          <motion.li
            key={step.title}
            className="relative flex gap-4"
            initial={reduced ? false : { opacity: 0, x: 32 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.4 }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          >
            <span className="relative z-10 flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-accent-300/50 bg-brand-950 font-display text-sm font-semibold text-accent-300">
              {number(index)}
            </span>
            <div className="min-w-0 flex-1 rounded-3xl border border-white/10 bg-white/[0.05] p-5">
              <step.icon className="h-6 w-6 text-accent-300" aria-hidden="true" />
              <h3 className="mt-3 font-display text-lg font-semibold tracking-tight">{step.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-300">{step.text}</p>
            </div>
          </motion.li>
        ))}
      </ol>
      <div className="relative mt-8">
        <OneLevelNote />
      </div>
    </div>
  );
}

export function HowItWorks() {
  const roomy = useMediaQuery('(min-width: 1024px) and (min-height: 620px)');
  const reduced = useReducedMotion();

  return (
    <section id="how-it-works" className="container-page scroll-mt-[88px] py-4" aria-labelledby="how-heading">
      {roomy && !reduced ? <PinnedProcess /> : <TimelineProcess />}
    </section>
  );
}
