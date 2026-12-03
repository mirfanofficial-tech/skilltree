import { ArrowRight, CalendarCheck, CircleDollarSign, Compass } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Reveal } from '@/components/animation/Reveal';
import { SectionReveal } from '@/components/animation/SectionReveal';
import { Stagger, StaggerItem } from '@/components/animation/Stagger';
import { Badge } from '@/components/ui/Badge';
import { Card, CardBody } from '@/components/ui/Card';
import { gradientFor } from '@/utils/format';

const posts = [
  {
    icon: Compass,
    category: 'Learning',
    title: 'How to choose a skill you can actually finish',
    excerpt:
      'A simple way to compare outcomes, time and practice before you commit to a course package.',
    date: 'Nov 24, 2026',
    readTime: '5 min read',
  },
  {
    icon: CircleDollarSign,
    category: 'Affiliates',
    title: 'One-level commissions, explained without the jargon',
    excerpt:
      'What you earn, when you earn it and why there is no team tree or recruitment payout to worry about.',
    date: 'Nov 18, 2026',
    readTime: '4 min read',
  },
  {
    icon: CalendarCheck,
    category: 'Productivity',
    title: 'A simple weekly plan for project-based learning',
    excerpt:
      'Turn a short course into a finished project with three focused sessions and one review block each week.',
    date: 'Nov 11, 2026',
    readTime: '6 min read',
  },
] as const;

/** Editorial preview cards; the full blog can grow from this same list later. */
export function BlogSection({ index }: { index: number }) {
  return (
    <SectionReveal
      index={index}
      id="blog"
      aria-labelledby="blog-heading"
      className="scroll-mt-24 py-20"
    >
      <div className="container-page">
        <Reveal className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <p className="eyebrow">From the blog</p>
            <h2 id="blog-heading" className="section-title mt-4">
              Ideas worth putting to work
            </h2>
            <p className="section-lead mt-3 max-w-xl">
              Short, practical reads on learning, freelancing and earning through skills you can show.
            </p>
          </div>
          <Link
            to="/blogs"
            className="group inline-flex items-center gap-2 text-sm font-semibold text-brand-800 transition-colors hover:text-brand-600 dark:text-brand-200"
          >
            Read the blog
            <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true" />
          </Link>
        </Reveal>

        <Stagger className="mt-10 grid gap-4 md:grid-cols-3">
          {posts.map((post) => (
            <StaggerItem key={post.title} className="h-full">
              <Card interactive className="group flex h-full flex-col overflow-hidden">
                <div
                  className={`relative flex h-36 items-center justify-center bg-gradient-to-br text-white ${gradientFor(post.title)}`}
                  aria-hidden="true"
                >
                  <div className="dot-grid absolute inset-0 text-white/20" />
                  <div className="absolute -right-8 -top-8 h-24 w-24 rounded-full bg-white/15" />
                  <div className="absolute -bottom-10 -left-6 h-28 w-28 rounded-full bg-black/10" />
                  <post.icon className="relative h-9 w-9 opacity-90" />
                </div>
                <CardBody className="flex flex-1 flex-col">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink-500 dark:text-ink-400">
                    <Badge variant="brand">{post.category}</Badge>
                    <span>{post.readTime}</span>
                  </div>
                  <h3 className="mt-3 font-display text-lg font-semibold leading-snug tracking-tight text-ink-950 transition-colors group-hover:text-brand-700 dark:text-white dark:group-hover:text-accent-300">
                    {post.title}
                  </h3>
                  <p className="mt-2 flex-1 text-sm leading-relaxed text-ink-500 dark:text-ink-300">{post.excerpt}</p>
                  <p className="mt-5 border-t border-ink-100 pt-4 text-[11px] font-medium uppercase tracking-wider text-ink-500 dark:border-ink-800">
                    {post.date}
                  </p>
                </CardBody>
              </Card>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </SectionReveal>
  );
}
