import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowUpRight, HeartHandshake, Mail, MessageCircle, ShieldCheck } from 'lucide-react';
import { Logo } from '@/components/Logo';
import { Reveal } from '@/components/animation/Reveal';
import { Stagger, StaggerItem } from '@/components/animation/Stagger';
import { useReducedMotion } from '@/hooks/useReducedMotion';

const groups = [
  {
    title: 'Explore',
    links: [
      { to: '/packages', label: 'All packages' },
      { to: '/shop', label: 'Shop' },
      { to: '/track-order', label: 'Track your order' },
      { to: '/#popular-courses', label: 'Popular courses' },
      { to: '/about', label: 'About us' },
      { to: '/reviews', label: 'Reviews' },
      { to: '/contact', label: 'Contact' },
    ],
  },
  {
    title: 'Learn',
    links: [
      { to: '/dashboard', label: 'Student dashboard' },
      { to: '/affiliate', label: 'Affiliate program' },
      { to: '/#how-it-works', label: 'How it works' },
      { to: '/#faq', label: 'FAQ' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { to: '/terms', label: 'Terms of service' },
      { to: '/privacy', label: 'Privacy policy' },
      { to: '/refund-policy', label: 'Refund policy' },
      { to: '/return-policy', label: 'Shop return policy' },
    ],
  },
];

export function Footer() {
  const reduced = useReducedMotion();

  return (
    <footer className="overflow-hidden bg-ink-950 text-ink-300">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <div className="relative">
          <div
            className="dot-grid pointer-events-none absolute -right-10 -top-10 h-64 w-64 text-white/[0.06]"
            aria-hidden="true"
          />
          <Stagger className="relative grid gap-10 md:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
            <Reveal>
              <Logo inverted />
              <p className="mt-5 max-w-xs text-sm leading-relaxed text-ink-400">
                Practical, project-based courses bundled into packages that help you learn a skill and actually use it.
              </p>
              <div className="mt-6 flex flex-wrap gap-2 text-[11px] font-medium text-ink-300">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-accent-300" /> Secure checkout
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5">
                  <HeartHandshake className="h-3.5 w-3.5 text-accent-300" /> 14-day refunds
                </span>
              </div>
              <div className="mt-6 flex items-center gap-2">
                <motion.a
                  href="mailto:hello@skillstree.online"
                  aria-label="Email SkillsTree"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/10 text-ink-300 transition-colors hover:border-accent-300/60 hover:text-accent-300"
                  whileHover={reduced ? undefined : { scale: 1.08 }}
                  transition={{ duration: 0.2 }}
                >
                  <Mail className="h-4 w-4" aria-hidden="true" />
                </motion.a>
                <Link
                  to="/contact"
                  aria-label="Contact SkillsTree"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/10 text-ink-300 transition-colors hover:border-accent-300/60 hover:text-accent-300"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </Reveal>
            {groups.map((group, groupIndex) => (
              <StaggerItem key={group.title}>
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-400">{group.title}</h3>
                <Stagger as="ul" className="mt-5 space-y-3" delay={groupIndex * 0.04}>
                  {group.links.map((link) => (
                    <StaggerItem as="li" key={link.to + link.label}>
                      <Link
                        to={link.to}
                        className="group inline-flex items-center gap-1 text-sm text-ink-400 transition-colors duration-200 hover:text-white"
                      >
                        {link.label}
                        <ArrowUpRight className="h-3 w-3 opacity-0 transition-opacity duration-200 group-hover:opacity-100" />
                      </Link>
                    </StaggerItem>
                  ))}
                </Stagger>
              </StaggerItem>
            ))}
          </Stagger>
          <div className="relative mt-12 flex flex-col gap-3 border-t border-white/10 pt-6 text-xs text-ink-400 sm:flex-row sm:items-center sm:justify-between">
            <p>© {new Date().getFullYear()} SkillsTree. All rights reserved.</p>
            <p className="max-w-md text-pretty">
              Commission is paid on actual package sales only — never on recruitment.
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
