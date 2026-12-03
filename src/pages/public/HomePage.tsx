import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  BadgeCheck,
  ChevronDown,
  CircleDollarSign,
  GraduationCap,
  PlayCircle,
  Sparkles,
  Target,
} from 'lucide-react';
import { PulseBadge } from '@/components/animation/PulseBadge';
import { Reveal } from '@/components/animation/Reveal';
import { ScrollProgress } from '@/components/animation/ScrollProgress';
import { SectionReveal } from '@/components/animation/SectionReveal';
import { Stagger, StaggerItem } from '@/components/animation/Stagger';
import { WordReveal } from '@/components/animation/WordReveal';
import { motionTransition } from '@/config/animation';
import { buttonClasses } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Card, CardBody } from '@/components/ui/Card';
import { CourseThumb } from '@/components/ui/CourseThumb';
import { BlogSection } from '@/components/home/BlogSection';
import { ReviewsSection } from '@/components/home/ReviewsSection';
import { StatsSection } from '@/components/home/StatsSection';
import { TeamSection } from '@/components/home/TeamSection';
import { WhyChooseUsSection } from '@/components/home/WhyChooseUsSection';
import { StartPopup } from '@/components/home/StartPopup';
import { CardSkeleton, EmptyState, ErrorState } from '@/components/ui/States';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { catalogService } from '@/services/catalogService';
import { errorMessage } from '@/services/errors';
import { formatCurrency, formatDuration, titleCase } from '@/utils/format';
import { notify } from '@/utils/toast';

const START_POPUP_KEY = 'skilltree_start_popup_seen';
const START_LEADS_KEY = 'skilltree_start_leads';

/** Remember dismissed popups and keep collected answers on this device. */
function readStorage(key: string): string | null {
  try {
    return window.sessionStorage.getItem(key) ?? window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function saveStartLead(data: { name: string; age: string; whatsapp: string; profession: string; message: string }) {
  try {
    const existing = window.localStorage.getItem(START_LEADS_KEY);
    const leads = existing ? (JSON.parse(existing) as unknown[]) : [];
    leads.push({ ...data, submittedAt: new Date().toISOString() });
    window.localStorage.setItem(START_LEADS_KEY, JSON.stringify(leads));
  } catch {
    // Storage can be unavailable in private mode; the toast still confirms the submission.
  }
}

/** Questions are static copy; answers avoid quoting catalogue numbers that admins can change. */
const faqs = [
  {
    question: 'How do I get access to the courses?',
    answer:
      'Choose a package, complete checkout and the courses included in that package appear in your student dashboard. You can start the first free preview lesson on any course page before you buy.',
  },
  {
    question: 'Can I preview a lesson before purchasing?',
    answer:
      'Yes. Lessons marked “Free preview” can be watched directly on the course page. The remaining lessons unlock after your purchase is approved.',
  },
  {
    question: 'How does the affiliate commission work?',
    answer:
      'It is a single-level programme: you earn a commission only when someone buys a package through your referral link. You never earn anything for signing people up or recruiting other affiliates. Each package has its own commission rate, shown on its detail page.',
  },
  {
    question: 'What if a course is not right for me?',
    answer:
      'We want learning to feel low-risk. Review our refund policy for the current refund window and how to submit a request; the policy page always reflects the admin-configurable setting.',
  },
];

export default function HomePage() {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const reduced = useReducedMotion();
  const [showStartPopup, setShowStartPopup] = useState(false);

  // Show "Not sure where to start?" popup once per visit, after a short delay.
  useEffect(() => {
    if (readStorage(START_POPUP_KEY)) return undefined;
    const timeout = setTimeout(() => setShowStartPopup(true), 7500);
    return () => clearTimeout(timeout);
  }, []);

  const dismissStartPopup = () => {
    setShowStartPopup(false);
    try {
      window.sessionStorage.setItem(START_POPUP_KEY, '1');
    } catch {
      // Ignore storage failures; closing the modal is what matters.
    }
  };

  // Featured packages and popular courses are always read from the service layer.
  const featuredQuery = useQuery({
    queryKey: ['packages', 'featured', 'home'],
    queryFn: () => catalogService.packages({ featured: true, activeOnly: true, pageSize: 3 }),
  });
  const coursesQuery = useQuery({
    queryKey: ['courses', 'published', 'home'],
    queryFn: () => catalogService.courses({ publishedOnly: true }),
  });

  const featuredPackages = featuredQuery.data?.items ?? [];
  const popularCourses = (coursesQuery.data ?? []).slice(0, 6);

  return (
    <div>
      <ScrollProgress />
      <StartPopup
        open={showStartPopup}
        onSubmit={(data) => {
          saveStartLead(data);
          notify.success(`Thanks ${data.name}! We'll help you find the right bundle.`);
        }}
        onClose={dismissStartPopup}
      />
      {/* ---------- Hero ---------- */}
      <SectionReveal index={0} className="relative overflow-hidden pb-12 pt-4 sm:pb-16 sm:pt-6">
        <div
          className="dot-grid pointer-events-none absolute -right-24 -top-24 h-[26rem] w-[26rem] text-brand-900/[0.12] dark:text-white/[0.06]"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -left-32 top-24 h-72 w-72 rounded-full bg-accent-300/40 blur-[90px] dark:bg-accent-500/10"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -right-10 bottom-0 h-80 w-80 rounded-full bg-brand-300/30 blur-[100px] dark:bg-brand-700/20"
          aria-hidden="true"
        />

        <div className="container-page relative grid gap-10 md:grid-cols-[1.08fr_0.92fr] md:items-center lg:gap-14">
          <Stagger className="max-w-2xl" stagger={0.07}>
            <StaggerItem>
              <span className="eyebrow">
                <Sparkles className="h-3.5 w-3.5 text-brand-600" aria-hidden="true" /> Practical learning, real projects
              </span>
            </StaggerItem>
            <StaggerItem>
              <h1 className="mt-5 font-display text-[2.55rem] font-semibold leading-[0.98] tracking-[-0.03em] text-ink-950 dark:text-white sm:text-[3.05rem] lg:text-[4.35rem]">
                <WordReveal
                  segments={[
                    { text: 'Learn the skill.' },
                    { text: 'Build the proof.', className: 'text-brand-700 dark:text-accent-300' },
                    { text: 'Share the value.', className: 'text-ink-500 dark:text-ink-400' },
                  ]}
                />
              </h1>
            </StaggerItem>
            <StaggerItem>
              <p className="mt-5 max-w-lg text-[15px] leading-relaxed text-ink-600 dark:text-ink-300 sm:text-base">
                skillTree bundles focused, project-based courses into packages you can actually finish. Learn at your
                own pace, then earn one-level commission when you share a package you believe in.
              </p>
            </StaggerItem>
            <StaggerItem>
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <Link to="/packages" className={buttonClasses('primary', 'lg')}>
                  Explore packages <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <a href="#how-it-works" className={buttonClasses('outline', 'lg')}>
                  <PlayCircle className="h-4 w-4" aria-hidden="true" /> How it works
                </a>
              </div>
            </StaggerItem>
            <StaggerItem>
              <ul className="mt-7 flex flex-wrap gap-x-7 gap-y-3 text-[13px] font-medium text-ink-600 dark:text-ink-300">
                <li className="inline-flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-100 text-brand-800 dark:bg-brand-950 dark:text-brand-300">
                    <CircleDollarSign className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  One-level commission
                </li>
                <li className="inline-flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-100 text-brand-800 dark:bg-brand-950 dark:text-brand-300">
                    <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  No recruitment payouts
                </li>
                <li className="inline-flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-100 text-brand-800 dark:bg-brand-950 dark:text-brand-300">
                    <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  Free preview lessons
                </li>
              </ul>
            </StaggerItem>
          </Stagger>

          <div className="relative mx-auto mt-2 w-full max-w-md md:mt-0 md:max-w-none">
            <div
              className="absolute -inset-6 rounded-[3rem] bg-accent-300/50 blur-2xl dark:bg-accent-500/10"
              aria-hidden="true"
            />
            <motion.figure
              className="relative -rotate-1 overflow-hidden rounded-[2rem] border border-ink-200/70 bg-ink-950 shadow-lift dark:border-ink-800"
              animate={reduced ? undefined : { y: [0, -10, 0] }}
              transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
            >
              <img
                src="/images/hero-girl-laptop-money.jpg"
                alt="A student holding her earnings while working on a laptop"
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

            <div className="absolute -right-3 top-6 rounded-full bg-accent-300 px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-ink-950 shadow-soft sm:-right-4">
              Free previews
            </div>
          </div>
        </div>
      </SectionReveal>

      {/* ---------- Stats counters ---------- */}
      <StatsSection index={1} />

      {/* ---------- Featured packages ---------- */}
      <SectionReveal index={2} className="container-page py-20" aria-labelledby="featured-heading">
        <Reveal className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <p className="eyebrow">Featured packages</p>
            <h2 id="featured-heading" className="section-title mt-4">
              Start with a bundle that fits your goal
            </h2>
            <p className="section-lead mt-3 max-w-xl">
              Every price and commission rate below comes straight from our live catalog.
            </p>
          </div>
          <Link to="/packages" className={buttonClasses('outline', 'md')}>
            View all packages <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </Reveal>

        <div aria-busy={featuredQuery.isLoading}>
          <Stagger className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {featuredQuery.isLoading && Array.from({ length: 3 }).map((_, index) => <CardSkeleton key={index} />)}
            {featuredQuery.isError && (
              <div className="md:col-span-3">
                <ErrorState message={errorMessage(featuredQuery.error)} onRetry={() => void featuredQuery.refetch()} />
              </div>
            )}
            {!featuredQuery.isLoading && !featuredQuery.isError && featuredPackages.length === 0 && (
              <div className="md:col-span-3">
                <EmptyState
                  title="No featured packages yet"
                  description="Our team is preparing the next set of bundles. Browse all packages to see what is available now."
                  action={<Link to="/packages" className={buttonClasses('primary', 'sm')}>Browse packages</Link>}
                />
              </div>
            )}
            {featuredPackages.map((pkg) => (
              <StaggerItem key={pkg.id} className="h-full">
                <Card interactive className="group flex h-full flex-col overflow-hidden" data-cursor="view">
                  <div className="relative overflow-hidden">
                    <CourseThumb
                      title={pkg.name}
                      className="h-40 w-full transition-transform duration-500 group-hover:scale-[1.04] motion-reduce:transform-none"
                    />
                    <span className="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-canvas-soft/95 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-brand-900 shadow-sm">
                      <Sparkles className="h-3 w-3" aria-hidden="true" /> Featured
                    </span>
                  </div>
                  <CardBody className="flex flex-1 flex-col p-6">
                    <div className="flex flex-wrap items-center gap-2">
                      <PulseBadge>
                        <Badge variant="brand">{pkg.courses.length} courses</Badge>
                      </PulseBadge>
                      <Badge variant="neutral">Package</Badge>
                    </div>
                    <h3 className="mt-4 font-display text-xl font-semibold tracking-tight text-ink-950 dark:text-white">
                      {pkg.name}
                    </h3>
                    <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-ink-500 dark:text-ink-300">
                      {pkg.description}
                    </p>
                    <div className="mt-5 flex items-end justify-between gap-3 border-t border-ink-100 pt-4 dark:border-ink-800">
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-500">Package price</p>
                        <p className="mt-1 font-display text-2xl font-semibold tracking-tight text-ink-950 transition-colors group-hover:text-brand-700 dark:text-white dark:group-hover:text-accent-300">
                          {formatCurrency(pkg.price, pkg.currency)}
                        </p>
                      </div>
                      <p className="text-right text-[10px] font-medium uppercase tracking-wider text-ink-500">
                        <span className="block text-xs font-bold normal-case tracking-tight text-brand-700 dark:text-accent-300">
                          {pkg.commissionPercent}% commission
                        </span>
                        one-level only
                      </p>
                    </div>
                    <Link
                      to={`/packages/${pkg.slug}`}
                      className={buttonClasses('primary', 'md', 'mt-5 w-full')}
                      aria-label={`View details for ${pkg.name}`}
                    >
                      View package <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </CardBody>
                </Card>
              </StaggerItem>
            ))}
          </Stagger>
        </div>
      </SectionReveal>

      {/* ---------- How it works ---------- */}
      <SectionReveal
        index={3}
        id="how-it-works"
        className="container-page scroll-mt-28 py-4"
        aria-labelledby="how-heading"
      >
        <div className="relative overflow-hidden rounded-[2.5rem] bg-brand-950 px-6 py-16 text-white sm:px-10 lg:px-14">
          <div className="dot-grid pointer-events-none absolute -right-10 -top-10 h-72 w-72 text-white/[0.07]" aria-hidden="true" />
          <div
            className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-brand-500/30 blur-[90px]"
            aria-hidden="true"
          />
          <Reveal className="relative mx-auto max-w-2xl text-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-accent-300">
              How it works
            </span>
            <h2 id="how-heading" className="mt-4 font-display text-[2rem] font-semibold leading-[1.05] tracking-tight sm:text-[2.6rem]">
              Three steps, no hidden levels
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed text-ink-300">
              A simple path from your first lesson to sharing a package with someone else.
            </p>
          </Reveal>

          <Stagger className="relative mt-12 grid gap-4 md:grid-cols-3">
            {[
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
            ].map((step, index) => (
              <StaggerItem as="li" key={step.title} className="h-full">
                <div className="flex h-full flex-col rounded-3xl border border-white/10 bg-white/[0.04] p-6 transition-colors duration-300 hover:border-accent-300/40 hover:bg-white/[0.07]">
                  <div className="flex items-center justify-between">
                    <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-accent-300/10 text-accent-300 ring-1 ring-accent-300/20">
                      <step.icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="font-display text-4xl font-semibold leading-none text-white/10">0{index + 1}</span>
                  </div>
                  <h3 className="mt-6 font-display text-lg font-semibold tracking-tight text-white">{step.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-300">{step.text}</p>
                </div>
              </StaggerItem>
            ))}
          </Stagger>

          <div className="relative mx-auto mt-8 max-w-3xl rounded-2xl border border-accent-300/25 bg-accent-300/10 px-5 py-4 text-sm leading-relaxed text-accent-50">
            <strong className="font-semibold text-accent-200">One level, always.</strong> Affiliate commission is paid
            only on package purchases made through your referral link. Inviting people to join does not pay a commission,
            and there are no downstream tiers.
          </div>
        </div>
      </SectionReveal>

      {/* ---------- Popular courses ---------- */}
      <SectionReveal
        index={4}
        id="popular-courses"
        className="container-page scroll-mt-28 py-20"
        aria-labelledby="courses-heading"
      >
        <Reveal className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <p className="eyebrow">Popular courses</p>
            <h2 id="courses-heading" className="section-title mt-4">
              Learn one skill at a time
            </h2>
            <p className="section-lead mt-3 max-w-xl">
              Preview a lesson, check the level, then pick a package that includes the courses you need.
            </p>
          </div>
          <Link to="/packages" className={buttonClasses('ghost', 'md')}>
            See all bundles <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </Reveal>

        <div aria-busy={coursesQuery.isLoading}>
          <Stagger className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {coursesQuery.isLoading && Array.from({ length: 6 }).map((_, index) => <CardSkeleton key={index} />)}
            {coursesQuery.isError && (
              <div className="sm:col-span-2 lg:col-span-3">
                <ErrorState message={errorMessage(coursesQuery.error)} onRetry={() => void coursesQuery.refetch()} />
              </div>
            )}
            {!coursesQuery.isLoading && !coursesQuery.isError && popularCourses.length === 0 && (
              <div className="sm:col-span-2 lg:col-span-3">
                <EmptyState
                  title="No published courses yet"
                  description="New lessons are on the way. Check back soon or browse our packages in the meantime."
                  action={<Link to="/packages" className={buttonClasses('primary', 'sm')}>Browse packages</Link>}
                />
              </div>
            )}
            {popularCourses.map((course) => {
              const totalSeconds = course.lessons.reduce((sum, lesson) => sum + lesson.durationSeconds, 0);
              return (
                <StaggerItem key={course.id} className="h-full">
                  <Card interactive className="group h-full overflow-hidden" data-cursor="view">
                    <Link to={`/courses/${course.slug}`} aria-label={`View ${course.title}`}>
                      <CourseThumb
                        title={course.title}
                        className="h-40 w-full transition-transform duration-500 group-hover:scale-105 motion-reduce:transform-none"
                      />
                    </Link>
                    <CardBody className="p-6">
                      <div className="flex flex-wrap gap-2">
                        <Badge variant="brand">{course.category}</Badge>
                        <Badge>{titleCase(course.level)}</Badge>
                      </div>
                      <h3 className="mt-4 font-display text-lg font-semibold leading-snug tracking-tight text-ink-950 dark:text-white">
                        <Link
                          to={`/courses/${course.slug}`}
                          className="transition-colors duration-200 hover:text-brand-700 dark:hover:text-accent-300"
                        >
                          {course.title}
                        </Link>
                      </h3>
                      <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-ink-500 dark:text-ink-300">
                        {course.description}
                      </p>
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-ink-100 pt-4 text-[11px] font-medium text-ink-500 dark:border-ink-800 dark:text-ink-400">
                        <span>{course.lessons.length} lessons · {formatDuration(totalSeconds)}</span>
                        <span>by {course.instructor}</span>
                      </div>
                    </CardBody>
                  </Card>
                </StaggerItem>
              );
            })}
          </Stagger>
        </div>
      </SectionReveal>

      {/* ---------- Team ---------- */}
      <TeamSection index={5} />

      {/* ---------- Blog ---------- */}
      <BlogSection index={6} />

      {/* ---------- Why choose us ---------- */}
      <WhyChooseUsSection index={7} />

      {/* ---------- Student reviews ---------- */}
      <ReviewsSection index={8} />

      {/* ---------- FAQ ---------- */}
      <SectionReveal index={9} id="faq" className="container-page scroll-mt-28 py-20" aria-labelledby="faq-heading">
        <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
          <Reveal className="lg:sticky lg:top-28 lg:self-start">
            <p className="eyebrow">FAQ</p>
            <h2 id="faq-heading" className="section-title mt-4">
              Good questions, clear answers
            </h2>
            <p className="section-lead mt-4 max-w-sm">
              Still curious? Our team is happy to help.
            </p>
            <Link to="/contact" className={buttonClasses('outline', 'md', 'mt-6')}>
              Contact us <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Reveal>
          <Reveal className="overflow-hidden rounded-3xl border border-ink-200/70 bg-white shadow-card dark:border-ink-800 dark:bg-ink-900">
            {faqs.map((faq, index) => {
              const isOpen = openFaq === index;
              return (
                <div key={faq.question} className="border-b border-ink-100 last:border-0 dark:border-ink-800">
                  <h3>
                    <button
                      type="button"
                      id={`faq-question-${index}`}
                      aria-expanded={isOpen}
                      aria-controls={`faq-answer-${index}`}
                      onClick={() => setOpenFaq(isOpen ? null : index)}
                      className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left font-display text-[15px] font-semibold tracking-tight text-ink-900 transition hover:bg-ink-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500 dark:text-ink-50 dark:hover:bg-ink-800/60"
                    >
                      {faq.question}
                      <motion.span
                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ink-100 text-ink-600 dark:bg-ink-800 dark:text-ink-300"
                        animate={{ rotate: isOpen ? 180 : 0 }}
                        transition={{ duration: reduced ? 0 : 0.25, ease: 'easeOut' }}
                      >
                        <ChevronDown className="h-4 w-4" aria-hidden="true" />
                      </motion.span>
                    </button>
                  </h3>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        id={`faq-answer-${index}`}
                        role="region"
                        aria-labelledby={`faq-question-${index}`}
                        className="overflow-hidden text-sm leading-relaxed text-ink-600 dark:text-ink-300"
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={motionTransition({ duration: reduced ? 0.12 : 0.3 })}
                      >
                        <p className="px-6 pb-6 pr-12">{faq.answer}</p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </Reveal>
        </div>
      </SectionReveal>

      {/* ---------- Closing CTA ---------- */}
      <SectionReveal index={10} className="container-page pb-20 pt-4">
        <Reveal className="relative overflow-hidden rounded-[2.5rem] bg-ink-950 px-6 py-16 text-center text-white sm:px-12">
          <div className="dot-grid pointer-events-none absolute inset-0 text-white/[0.06]" aria-hidden="true" />
          <motion.div
            className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-accent-400/20 blur-[80px]"
            aria-hidden="true"
            animate={reduced ? undefined : { y: [0, -14, 0], x: [0, -8, 0] }}
            transition={{ duration: 13, repeat: Infinity, ease: 'easeInOut' }}
          />
          <motion.div
            className="pointer-events-none absolute -bottom-24 -left-12 h-64 w-64 rounded-full bg-brand-500/30 blur-[80px]"
            aria-hidden="true"
            animate={reduced ? undefined : { y: [0, 12, 0], x: [0, 8, 0] }}
            transition={{ duration: 15, repeat: Infinity, ease: 'easeInOut' }}
          />
          <div className="relative mx-auto max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-accent-300/30 bg-accent-300/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-accent-200">
              <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" /> Start today
            </span>
            <h2 className="mt-5 font-display text-[2.1rem] font-semibold leading-[1.05] tracking-tight sm:text-[3.1rem]">
              Your next skill starts here
            </h2>
            <p className="mx-auto mt-4 max-w-lg text-[15px] leading-relaxed text-ink-300">
              Browse the catalog, watch a free preview and choose the package that moves you forward.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link to="/packages" className={buttonClasses('secondary', 'lg')}>
                Browse packages <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                to="/register"
                className={buttonClasses(
                  'outline',
                  'lg',
                  'border-white/20 bg-white/5 text-white backdrop-blur hover:border-white/30 hover:bg-white/10 hover:text-white',
                )}
              >
                Create an account
              </Link>
            </div>
            <p className="mt-6 text-[11px] font-medium uppercase tracking-[0.16em] text-ink-400">
              14-day refunds · Secure checkout · One-level commissions
            </p>
          </div>
        </Reveal>
      </SectionReveal>
    </div>
  );
}
