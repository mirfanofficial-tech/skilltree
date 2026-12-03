import {
  CircleDollarSign,
  CreditCard,
  MessageCircle,
  PlayCircle,
  Target,
  Users,
} from 'lucide-react';
import { Reveal } from '@/components/animation/Reveal';
import { SectionReveal } from '@/components/animation/SectionReveal';
import { Stagger, StaggerItem } from '@/components/animation/Stagger';
import { InfoNote } from '@/components/ui/Misc';

const reasons = [
  {
    icon: Target,
    title: 'Project-first lessons',
    text: 'Each course is built around something you can finish and show, not just a list of videos.',
  },
  {
    icon: Users,
    title: 'Trainers who still practise',
    text: 'Learn from people who use the skill in real work and teach the decisions behind it.',
  },
  {
    icon: CircleDollarSign,
    title: 'One level, always',
    text: 'Affiliates earn on actual package sales. There is no team tree or recruitment payout.',
  },
  {
    icon: PlayCircle,
    title: 'Preview before you buy',
    text: 'Watch free lessons on any course page and check the fit before you choose a package.',
  },
  {
    icon: CreditCard,
    title: 'Local payment options',
    text: 'Pay by card, JazzCash, EasyPaisa or bank transfer, with a clear manual approval flow.',
  },
  {
    icon: MessageCircle,
    title: 'Support that answers',
    text: 'Questions about an order, a package or a payout go to a real team that follows up.',
  },
] as const;

/** Trust-building benefits section between the blog and student reviews. */
export function WhyChooseUsSection({ index }: { index: number }) {
  return (
    <SectionReveal
      index={index}
      id="why-us"
      aria-labelledby="why-us-heading"
      className="scroll-mt-24 py-20"
    >
      <div className="container-page grid gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:items-start">
        <Reveal className="lg:sticky lg:top-28">
          <p className="eyebrow">Why choose us</p>
          <h2 id="why-us-heading" className="section-title mt-4">
            Built for finishing, not collecting courses
          </h2>
          <p className="section-lead mt-4 max-w-md">
            A package should make the next step obvious. We keep lessons focused, payments transparent and the affiliate
            programme simple enough to explain in one sentence.
          </p>
          <div className="mt-6">
            <InfoNote tone="success">
              <strong>No hidden levels.</strong> One paid package can create one commission for one affiliate. Sharing is
              optional, and buying never depends on recruiting anyone.
            </InfoNote>
          </div>
        </Reveal>

        <Stagger className="grid gap-x-8 gap-y-2 sm:grid-cols-2">
          {reasons.map((reason, reasonIndex) => (
            <StaggerItem key={reason.title} className="h-full">
              <div className="group h-full border-t border-ink-200/80 py-6 dark:border-ink-800">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-brand-100 text-brand-800 transition-colors duration-300 group-hover:bg-brand-800 group-hover:text-accent-200 dark:bg-brand-950 dark:text-brand-300">
                    <reason.icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="font-display text-xs font-semibold tracking-widest text-ink-300 dark:text-ink-600">
                    0{reasonIndex + 1}
                  </span>
                </div>
                <h3 className="mt-4 font-display text-base font-semibold tracking-tight text-ink-950 dark:text-white">
                  {reason.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-500 dark:text-ink-300">{reason.text}</p>
              </div>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </SectionReveal>
  );
}
