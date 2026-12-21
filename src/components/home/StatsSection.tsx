import { GraduationCap, Radio, Users, Wallet } from 'lucide-react';
import { CountUp } from '@/components/animation/CountUp';
import { SectionReveal } from '@/components/animation/SectionReveal';
import { Stagger, StaggerItem } from '@/components/animation/Stagger';

const stats = [
  { icon: Users, value: 100, suffix: 'K+', label: 'Happy students' },
  { icon: Wallet, value: 20, suffix: 'Cr+', label: 'Community earnings' },
  { icon: Radio, value: 100, suffix: '+', label: 'Live trainings' },
  { icon: GraduationCap, value: 10, suffix: '+', label: 'Trainers & courses' },
] as const;

/** Social-proof counters shown directly below the hero. */
export function StatsSection({ index }: { index: number }) {
  return (
    <SectionReveal
      index={index}
      aria-label="SkillsTree by the numbers"
      className="relative z-10 mx-auto -mt-6 w-full max-w-7xl px-4 sm:px-6 lg:px-8"
    >
      <Stagger className="relative grid overflow-hidden rounded-[1.75rem] bg-ink-950 text-white shadow-lift sm:grid-cols-2 lg:grid-cols-4">
        <div
          className="dot-grid pointer-events-none absolute inset-0 text-white/[0.05]"
          aria-hidden="true"
        />
        {stats.map((stat, statIndex) => (
          <StaggerItem
            key={stat.label}
            className={`relative flex items-center gap-4 px-6 py-6 ${
              statIndex === 1
                ? 'border-t border-white/10 sm:border-l sm:border-t-0'
                : statIndex === 2
                  ? 'border-t border-white/10 lg:border-l lg:border-t-0'
                  : statIndex === 3
                    ? 'border-t border-white/10 sm:border-l lg:border-t-0'
                    : ''
            }`}
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/[0.06] text-accent-300 ring-1 ring-white/10">
              <stat.icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="font-display text-[1.75rem] font-semibold leading-none tracking-tight text-white">
                <CountUp value={stat.value} />
                <span className="text-accent-300">{stat.suffix}</span>
              </p>
              <p className="mt-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-ink-400">
                {stat.label}
              </p>
            </div>
          </StaggerItem>
        ))}
      </Stagger>
    </SectionReveal>
  );
}
