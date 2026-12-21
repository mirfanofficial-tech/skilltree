import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { SectionReveal } from '@/components/animation/SectionReveal';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/Misc';
import { formatDate } from '@/utils/format';

function LegalSection({ id, title, index, children }: { id: string; title: string; index: number; children: ReactNode }) {
  return (
    <SectionReveal index={index} id={id} className="scroll-mt-28 border-b border-ink-200/60 py-8 first:pt-0 last:border-0 last:pb-0 dark:border-ink-800">
      <h2 className="text-lg font-semibold tracking-tight text-ink-950 dark:text-white">{title}</h2>
      <div className="mt-3 space-y-3 text-sm leading-relaxed text-ink-600 dark:text-ink-300">{children}</div>
    </SectionReveal>
  );
}

export default function PrivacyPage() {
  return (
    <div className="container-page py-12 sm:py-16">
      <PageHeader
        eyebrow="Legal"
        title="Privacy policy"
        description="What information SkillsTree collects, why we use it and the choices you have."
      />
      <p className="mt-3 text-xs text-ink-500 dark:text-ink-400">Last updated {formatDate('2026-01-15')}</p>

      <div className="mt-8 grid gap-8 lg:grid-cols-[240px_1fr]">
        <nav aria-label="On this page" className="lg:sticky lg:top-24 lg:self-start">
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-ink-400">On this page</p>
            <ul className="mt-3 space-y-2 text-sm">
              {[
                ['privacy-collect', 'What we collect'],
                ['privacy-use', 'How we use it'],
                ['privacy-sharing', 'Sharing'],
                ['privacy-cookies', 'Cookies & referrals'],
                ['privacy-retention', 'Security & retention'],
                ['privacy-rights', 'Your choices'],
                ['privacy-children', 'Children'],
                ['privacy-contact', 'Contact'],
              ].map(([id, label]) => (
                <li key={id}>
                  <a href={`#${id}`} className="text-brand-700 hover:underline dark:text-brand-300">{label}</a>
                </li>
              ))}
            </ul>
          </Card>
        </nav>

        <Card className="px-5 py-6 sm:px-8 sm:py-8">
          <LegalSection index={0} id="privacy-collect" title="1. Information we collect">
            <p>
              We collect the details you give us when you register, buy a package or contact support: your name, email
              address, order details and any message you send. We also store learning progress such as completed
              lessons so you can resume where you left off.
            </p>
            <p>
              Basic technical information (for example, browser type and pages visited) may be used to keep the site
              secure and improve the learning experience.
            </p>
          </LegalSection>

          <LegalSection index={1} id="privacy-use" title="2. How we use your information">
            <p>
              We use your information to create and secure your account, deliver purchased courses, process payments,
              answer support requests, calculate affiliate referrals and send important service updates.
            </p>
            <p>We do not sell your personal information.</p>
          </LegalSection>

          <LegalSection index={2} id="privacy-sharing" title="3. Sharing and service providers">
            <p>
              Data is shared only where needed to run the service — for example with payment providers to complete a
              purchase or with infrastructure providers that host the platform. Affiliates see aggregate performance
              data, not your private learning information.
            </p>
            <p>We may also disclose information when required to comply with applicable law.</p>
          </LegalSection>

          <LegalSection index={3} id="privacy-cookies" title="4. Cookies and referral links">
            <p>
              Essential cookies keep your session working. When you follow an affiliate link, we store a referral code
              in a cookie for 30 days so a later purchase can be attributed to that referral. The code is sent with the
              order and used only to calculate a single-level commission.
            </p>
            <p>You can clear or block cookies in your browser settings at any time.</p>
          </LegalSection>

          <LegalSection index={4} id="privacy-retention" title="5. Security and retention">
            <p>
              We use reasonable technical and organisational measures to protect your data. No system is completely
              secure, so please use a strong, unique password and tell us if you notice anything unusual.
            </p>
            <p>
              We keep account, order and learning records for as long as needed to provide the service and meet legal or
              accounting obligations, then remove or anonymise them.
            </p>
          </LegalSection>

          <LegalSection index={5} id="privacy-rights" title="6. Your choices">
            <p>
              You can update your profile, request a copy of your information or ask for deletion by contacting us. We
              may need to keep certain records where required by law or to resolve an order dispute.
            </p>
          </LegalSection>

          <LegalSection index={6} id="privacy-children" title="7. Children">
            <p>
              SkillsTree is intended for learners who can enter into a purchase agreement. We do not knowingly collect
              personal information from young children. Guardians who believe a child has provided information can
              contact us for removal.
            </p>
          </LegalSection>

          <LegalSection index={7} id="privacy-contact" title="8. Changes and contact">
            <p>
              We may update this policy as our practices or legal obligations change. Questions can be sent through our{' '}
              <Link to="/contact" className="font-medium text-brand-700 hover:underline dark:text-brand-300">contact page</Link>.
            </p>
          </LegalSection>
        </Card>
      </div>
    </div>
  );
}
