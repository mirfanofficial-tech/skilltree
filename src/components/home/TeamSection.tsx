import { Reveal } from '@/components/animation/Reveal';
import { SectionReveal } from '@/components/animation/SectionReveal';
import { Stagger, StaggerItem } from '@/components/animation/Stagger';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { gradientFor, initials } from '@/utils/format';

const team = [
  {
    name: 'Ayesha Khan',
    role: 'Digital Marketing Lead',
    bio: 'Turns campaigns into repeatable playbooks learners can run for their own projects.',
    tags: ['SEO', 'Paid social'],
  },
  {
    name: 'Bilal Ahmed',
    role: 'Freelancing & Growth Mentor',
    bio: 'Helps learners package their first service and find their first paying client.',
    tags: ['Upwork', 'Positioning'],
  },
  {
    name: 'Sana Malik',
    role: 'Video Editing Coach',
    bio: 'Teaches story-first editing for short-form video that holds attention.',
    tags: ['Premiere Pro', 'Short-form'],
  },
  {
    name: 'Usman Raza',
    role: 'Web & Product Trainer',
    bio: 'Builds practical web projects with learners instead of teaching theory in isolation.',
    tags: ['React', 'Product'],
  },
] as const;

/** Trainer profiles; placed after the popular courses section. */
export function TeamSection({ index }: { index: number }) {
  return (
    <SectionReveal
      index={index}
      id="team"
      aria-labelledby="team-heading"
      className="scroll-mt-24 border-y border-ink-200/60 bg-canvas-soft py-20 dark:border-ink-800 dark:bg-ink-900/40"
    >
      <div className="container-page">
        <Reveal className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <p className="eyebrow">Meet the team</p>
            <h2 id="team-heading" className="section-title mt-4">
              Trainers who still build
            </h2>
            <p className="section-lead mt-3 max-w-xl">
              Every course is led by someone who uses the skill in real projects, so lessons stay practical and current.
            </p>
          </div>
        </Reveal>

        <Stagger className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {team.map((member) => (
            <StaggerItem key={member.name} className="h-full">
              <Card interactive className="flex h-full flex-col items-center p-6 text-center">
                <span
                  className={`flex h-20 w-20 items-center justify-center rounded-[1.5rem] bg-gradient-to-br font-display text-xl font-bold text-white shadow-inner ${gradientFor(member.name)}`}
                  aria-hidden="true"
                >
                  {initials(member.name)}
                </span>
                <h3 className="mt-5 font-display text-lg font-semibold tracking-tight text-ink-950 dark:text-white">
                  {member.name}
                </h3>
                <p className="mt-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-700 dark:text-brand-300">
                  {member.role}
                </p>
                <p className="mt-3 flex-1 text-sm leading-relaxed text-ink-500 dark:text-ink-300">{member.bio}</p>
                <div className="mt-4 flex flex-wrap justify-center gap-1.5">
                  {member.tags.map((tag) => (
                    <Badge key={tag} variant="neutral">
                      {tag}
                    </Badge>
                  ))}
                </div>
              </Card>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </SectionReveal>
  );
}
