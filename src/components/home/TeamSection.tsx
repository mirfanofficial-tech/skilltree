import { useQuery } from '@tanstack/react-query';
import { Reveal } from '@/components/animation/Reveal';
import { SectionReveal } from '@/components/animation/SectionReveal';
import { TeamDeck } from '@/components/home/TeamDeck';
import { contentService } from '@/services/contentService';

/** Trainer profiles; placed after the popular courses section. */
export function TeamSection({ index }: { index: number }) {
  const { data: team = [] } = useQuery({ queryKey: ['content', 'team'], queryFn: () => contentService.list('team') });

  // Managed from Admin → Team; the section is left out when there is nothing to show.
  if (team.length === 0) return null;

  return (
    <SectionReveal
      index={index}
      id="team"
      aria-labelledby="team-heading"
      className="scroll-mt-24 overflow-x-clip border-y border-ink-200/60 bg-canvas-soft py-20 dark:border-ink-800 dark:bg-ink-900/40"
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

        <TeamDeck team={team} />
      </div>
    </SectionReveal>
  );
}
