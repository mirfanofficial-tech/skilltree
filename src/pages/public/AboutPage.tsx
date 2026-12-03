import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  BadgeCheck,
  BookOpen,
  CircleDollarSign,
  GraduationCap,
  HeartHandshake,
  Layers,
  Lightbulb,
  PlayCircle,
  ShieldCheck,
  Sparkles,
  Target,
  Users,
} from 'lucide-react';
import { SectionReveal } from '@/components/animation/SectionReveal';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { buttonClasses } from '@/components/ui/Button';
import { Card, CardBody } from '@/components/ui/Card';
import { InfoNote, StatCard } from '@/components/ui/Misc';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/States';
import { catalogService } from '@/services/catalogService';
import { errorMessage } from '@/services/errors';

export default function AboutPage() {
  const reduced = useReducedMotion();
  const packagesQuery = useQuery({
    queryKey: ['packages', 'public', 'about-stats'],
    queryFn: () => catalogService.packages({ activeOnly: true, pageSize: 100 }),
  });
  const coursesQuery = useQuery({
    queryKey: ['courses', 'published', 'about-stats'],
    queryFn: () => catalogService.courses({ publishedOnly: true }),
  });

  const packages = packagesQuery.data?.items ?? [];
  const courses = coursesQuery.data ?? [];
  const lessonCount = courses.reduce((sum, course) => sum + course.lessons.length, 0);
  const isStatsLoading = packagesQuery.isLoading || coursesQuery.isLoading;
  const statsError = packagesQuery.isError ? packagesQuery.error : coursesQuery.isError ? coursesQuery.error : null;
  const retryStats = () => {
    if (packagesQuery.isError) void packagesQuery.refetch();
    if (coursesQuery.isError) void coursesQuery.refetch();
  };

  const values = [
    {
      icon: Target,
      title: 'Practical over theoretical',
      text: 'Every lesson should help you do something real. We favour projects, checklists and clear outcomes over vague promises.',
    },
    {
      icon: Lightbulb,
      title: 'Clarity at every step',
      text: 'Plain language, visible progress and honest loading and error states — learning should never leave you guessing.',
    },
    {
      icon: HeartHandshake,
      title: 'Low-risk learning',
      text: 'Preview a lesson before you buy, read the refund policy up front and know exactly what a package includes.',
    },
    {
      icon: ShieldCheck,
      title: 'Fair sharing',
      text: 'Our affiliate programme rewards actual package sales at a single level. No recruitment chains, no hidden tiers.',
    },
  ];

  return (
    <div>
      {/* ---------- Hero ---------- */}
      <SectionReveal index={0} className="relative overflow-hidden border-b border-ink-200/60 bg-gradient-to-br from-brand-700 via-brand-600 to-ink-950 text-white dark:border-ink-800">
        <div className="absolute -right-20 -top-24 h-72 w-72 rounded-full bg-white/10" aria-hidden="true" />
        <div className="absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-black/10" aria-hidden="true" />
        <div className="container-page relative py-16 sm:py-24">
          <div className="grid items-center gap-12 lg:grid-cols-2">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> About SkillTree
              </span>
              <h1 className="mt-6 max-w-3xl text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
                Skills you can use, not just watch.
              </h1>
              <p className="mt-6 max-w-2xl text-base leading-relaxed text-white/80 sm:text-lg">
                We build focused course bundles for curious people who want to learn, make something and then share what
                they learned — with a simple, one-level reward for real referrals.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link to="/packages" className={buttonClasses('secondary', 'lg', 'bg-brand-50 text-brand-700 hover:bg-brand-100')}>
                  Explore packages <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link to="/contact" className={buttonClasses('outline', 'lg', 'border-ink-300 bg-white/10 text-ink-700 hover:bg-ink-50 dark:border-ink-700 dark:bg-ink-900 dark:text-ink-200 dark:hover:bg-ink-800')}>
                  Talk to us
                </Link>
              </div>
            </div>

            <div className="relative">
              <div className="absolute -inset-6 rounded-[3rem] bg-accent-300/50 blur-2xl dark:bg-accent-500/10" aria-hidden="true" />
              <motion.figure
                className="relative -rotate-1 overflow-hidden rounded-[2rem] border border-white/20 bg-ink-950 shadow-lift"
                animate={reduced ? undefined : { y: [0, -10, 0] }}
                transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
              >
                <img
                  src="/images/about-hero.jpg"
                  alt="A student earning money from home while working on a laptop"
                  width={1000}
                  height={1250}
                  loading="eager"
                  className="h-[20rem] w-full object-cover object-[50%_32%] sm:h-[24rem] md:h-[clamp(20rem,52vh,30rem)]"
                />
                <div
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink-950/85 via-ink-950/15 to-transparent"
                  aria-hidden="true"
                />
                <figcaption className="absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-3 p-5 text-white sm:p-6">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-accent-300">
                      Learn → build → earn
                    </p>
                    <p className="mt-1 font-display text-lg font-semibold leading-tight">
                      Skills that pay for themselves
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-canvas-soft/95 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-ink-950 shadow-sm">
                    <CircleDollarSign className="h-3.5 w-3.5 text-brand-700" aria-hidden="true" />
                    One-level commission
                  </span>
                </figcaption>
              </motion.figure>
            </div>
          </div>
        </div>
      </SectionReveal>

      {/* ---------- Mission ---------- */}
      <SectionReveal index={1} className="container-page py-16" aria-labelledby="mission-heading">
        <div className="grid gap-10 lg:grid-cols-2 lg:items-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-600 dark:text-brand-400">Our mission</p>
            <h2 id="mission-heading" className="mt-1 text-2xl font-bold tracking-tight text-ink-950 dark:text-white sm:text-3xl">
              Make useful learning easy to start and easy to finish
            </h2>
            <p className="mt-4 leading-relaxed text-ink-600 dark:text-ink-300">
              Too much online learning ends as a shelf of half-watched videos. SkillTree takes a different approach:
              small, well-structured courses grouped into packages with a clear outcome. You can preview a lesson, see
              the price before you commit and track progress in one place.
            </p>
            <p className="mt-4 leading-relaxed text-ink-600 dark:text-ink-300">
              When a package genuinely helps you, sharing it should be straightforward. That is why our affiliate
              programme pays a commission on the package sale itself — once, at one level.
            </p>
          </div>
          <Card className="bg-ink-50 p-8 dark:bg-ink-900">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-100 text-brand-600 dark:bg-brand-950 dark:text-brand-300">
              <GraduationCap className="h-5 w-5" aria-hidden="true" />
            </div>
            <blockquote className="mt-5 text-xl font-semibold leading-snug text-ink-950 dark:text-white">
              “Learn the skill, build the project, then share the path — not the person count.”
            </blockquote>
            <p className="mt-4 text-sm text-ink-500 dark:text-ink-400">The idea behind every bundle we publish.</p>
          </Card>
        </div>
      </SectionReveal>

      {/* ---------- Live stats ---------- */}
      <SectionReveal index={2} className="bg-canvas-soft py-16 dark:bg-ink-900/40" aria-labelledby="stats-heading">
        <div className="container-page">
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-600 dark:text-brand-400">At a glance</p>
          <h2 id="stats-heading" className="mt-1 text-2xl font-bold tracking-tight text-ink-950 dark:text-white sm:text-3xl">
            The catalog today
          </h2>
          <p className="mt-2 text-sm text-ink-500 dark:text-ink-400">
            These numbers are read live from the catalog, not fixed marketing copy.
          </p>

          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-busy={isStatsLoading}>
            {isStatsLoading && Array.from({ length: 3 }).map((_, index) => <Skeleton key={index} className="h-32 rounded-2xl" />)}
            {statsError && (
              <div className="sm:col-span-2 lg:col-span-3">
                <ErrorState message={errorMessage(statsError)} onRetry={retryStats} />
              </div>
            )}
            {!isStatsLoading && !statsError && packages.length === 0 && courses.length === 0 && (
              <div className="sm:col-span-2 lg:col-span-3">
                <EmptyState
                  title="Catalog is being prepared"
                  description="Check back soon — our first packages and courses will appear here automatically."
                />
              </div>
            )}
            {!isStatsLoading && !statsError && (packages.length > 0 || courses.length > 0) && (
              <>
                <StatCard
                  label="Active packages"
                  value={packages.length}
                  icon={<Layers className="h-5 w-5" aria-hidden="true" />}
                  subtext="Bundles available to purchase"
                />
                <StatCard
                  label="Published courses"
                  value={courses.length}
                  icon={<BookOpen className="h-5 w-5" aria-hidden="true" />}
                  subtext="Structured, project-based learning"
                  tone="sky"
                />
                <StatCard
                  label="Lessons"
                  value={lessonCount}
                  icon={<PlayCircle className="h-5 w-5" aria-hidden="true" />}
                  subtext="Including free previews"
                  tone="emerald"
                />
              </>
            )}
          </div>
        </div>
      </SectionReveal>

      {/* ---------- Values ---------- */}
      <SectionReveal index={3} className="container-page py-16" aria-labelledby="values-heading">
        <div className="text-center">
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-600 dark:text-brand-400">What we value</p>
          <h2 id="values-heading" className="mt-1 text-2xl font-bold tracking-tight text-ink-950 dark:text-white sm:text-3xl">
            Four promises we keep
          </h2>
        </div>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {values.map((value) => (
            <Card key={value.title} className="p-6">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-950 dark:text-brand-300">
                <value.icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="mt-4 font-semibold text-ink-950 dark:text-white">{value.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-500 dark:text-ink-400">{value.text}</p>
            </Card>
          ))}
        </div>
      </SectionReveal>

      {/* ---------- Affiliate explanation ---------- */}
      <SectionReveal index={4} className="bg-canvas-soft py-16 dark:bg-ink-900/40" aria-labelledby="affiliate-heading">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:px-6 lg:grid-cols-[1fr_1fr] lg:px-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-600 dark:text-brand-400">Affiliate programme</p>
            <h2 id="affiliate-heading" className="mt-1 text-2xl font-bold tracking-tight text-ink-950 dark:text-white sm:text-3xl">
              One level. Real purchases. No recruitment game.
            </h2>
            <p className="mt-4 leading-relaxed text-ink-600 dark:text-ink-300">
              Affiliates share a link to a package. When someone buys through that link, the affiliate earns the
              commission rate configured for that package. That is the whole model.
            </p>
            <div className="mt-6 max-w-xl">
              <InfoNote tone="success">
                <strong>Commission is never paid for recruitment.</strong> Bringing people into the programme, building a
                team or signing up new affiliates does not create a commission. There is only one level.
              </InfoNote>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <CardBody className="border border-ink-200/70 bg-white dark:border-ink-800 dark:bg-ink-900">
              <Users className="h-5 w-5 text-brand-500" aria-hidden="true" />
              <h3 className="mt-3 font-semibold text-ink-950 dark:text-white">You share</h3>
              <p className="mt-1 text-sm text-ink-500 dark:text-ink-400">Send your referral link to someone who wants the skill.</p>
            </CardBody>
            <CardBody className="border border-ink-200/70 bg-white dark:border-ink-800 dark:bg-ink-900">
              <BadgeCheck className="h-5 w-5 text-brand-500" aria-hidden="true" />
              <h3 className="mt-3 font-semibold text-ink-950 dark:text-white">They purchase</h3>
              <p className="mt-1 text-sm text-ink-500 dark:text-ink-400">A completed package order creates the referral.</p>
            </CardBody>
            <CardBody className="border border-ink-200/70 bg-white dark:border-ink-800 dark:bg-ink-900">
              <CircleDollarSign className="h-5 w-5 text-brand-500" aria-hidden="true" />
              <h3 className="mt-3 font-semibold text-ink-950 dark:text-white">You earn once</h3>
              <p className="mt-1 text-sm text-ink-500 dark:text-ink-400">The rate is shown on each package; no deeper tiers exist.</p>
            </CardBody>
            <CardBody className="border border-ink-200/70 bg-white dark:border-ink-800 dark:bg-ink-900">
              <ShieldCheck className="h-5 w-5 text-brand-500" aria-hidden="true" />
              <h3 className="mt-3 font-semibold text-ink-950 dark:text-white">Refunds reverse it</h3>
              <p className="mt-1 text-sm text-ink-500 dark:text-ink-400">If the order is refunded, the referral commission is reversed too.</p>
            </CardBody>
          </div>
        </div>
      </SectionReveal>

      {/* ---------- CTA ---------- */}
      <SectionReveal index={5} className="container-page py-16">
        <Card className="flex flex-col items-start gap-6 bg-gradient-to-br from-brand-700 to-brand-900 p-8 text-white sm:flex-row sm:items-center sm:justify-between sm:p-10">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">Ready to start?</h2>
            <p className="mt-2 max-w-xl text-sm text-white/80">
              Pick a package, watch a free preview and make your next skill something you can show.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link to="/packages" className={buttonClasses('secondary', 'md', 'bg-brand-50 text-brand-700 hover:bg-brand-100')}>
              Browse packages <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link to="/register" className={buttonClasses('outline', 'md', 'border-white/30 bg-white/10 text-white hover:bg-white/20')}>
              Join SkillTree
            </Link>
          </div>
        </Card>
      </SectionReveal>
    </div>
  );
}
