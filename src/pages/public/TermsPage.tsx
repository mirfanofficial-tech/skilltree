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

export default function TermsPage() {
  return (
    <div className="container-page py-12 sm:py-16">
      <PageHeader
        eyebrow="Legal"
        title="Terms of service"
        description="Plain-language terms for using SkillsTree, buying a package and joining the affiliate programme."
      />
      <p className="mt-3 text-xs text-ink-500 dark:text-ink-400">Last updated {formatDate('2026-01-15')}</p>

      <div className="mt-8 grid gap-8 lg:grid-cols-[240px_1fr]">
        <nav aria-label="On this page" className="lg:sticky lg:top-24 lg:self-start">
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-ink-400">On this page</p>
            <ul className="mt-3 space-y-2 text-sm">
              {[
                ['terms-acceptance', 'Acceptance'],
                ['terms-accounts', 'Accounts'],
                ['terms-purchases', 'Purchases'],
                ['terms-access', 'Course access'],
                ['terms-affiliate', 'Affiliate programme'],
                ['terms-refunds', 'Refunds'],
                ['terms-content', 'Content ownership'],
                ['terms-changes', 'Changes & contact'],
              ].map(([id, label]) => (
                <li key={id}>
                  <a href={`#${id}`} className="text-brand-700 hover:underline dark:text-brand-300">{label}</a>
                </li>
              ))}
            </ul>
          </Card>
        </nav>

        <Card className="px-5 py-6 sm:px-8 sm:py-8">
          <LegalSection index={0} id="terms-acceptance" title="1. Acceptance of terms">
            <p>
              By creating an account, browsing our catalog or purchasing a package, you agree to these terms. If you do
              not agree, please do not use the service. We may update these terms as the platform evolves.
            </p>
          </LegalSection>

          <LegalSection index={1} id="terms-accounts" title="2. Accounts and access">
            <p>
              You are responsible for keeping your login details secure and for activity that happens under your
              account. Provide accurate information when you register, and contact us promptly if you suspect
              unauthorised access.
            </p>
            <p>
              We may suspend or close accounts that are used for abuse, fraud or behaviour that harms other learners or
              the platform.
            </p>
          </LegalSection>

          <LegalSection index={2} id="terms-purchases" title="3. Packages, pricing and payment">
            <p>
              Each package lists its own price, currency and included courses in the live catalog. Prices and
              availability can change, but the price shown when you place an order is the price charged for that order.
              Payment is processed through the methods offered at checkout.
            </p>
            <p>
              An order is confirmed once payment is completed or, for JazzCash, EasyPaisa and bank transfers, once our
              team approves the submitted proof of payment.
            </p>
          </LegalSection>

          <LegalSection index={3} id="terms-access" title="4. Free previews and course access">
            <p>
              Lessons marked as free previews may be watched without an account or purchase. Full lesson access is
              granted to learners enrolled through a purchased package and is for your personal use. Sharing login
              details or distributing lesson videos is not permitted.
            </p>
          </LegalSection>

          <LegalSection index={4} id="terms-affiliate" title="5. Affiliate programme — one level only">
            <p>
              The affiliate programme pays a commission on actual package purchases made through your referral link.
              The rate is configured per package and shown on its detail page. Commission is <strong>single-level</strong>:
              you are paid only for the purchase itself.
            </p>
            <p>
              No commission is paid for recruitment, signing up other affiliates or activity below your own referral. If
              an order is refunded, the related referral commission is reversed.
            </p>
          </LegalSection>

          <LegalSection index={5} id="terms-refunds" title="6. Refunds">
            <p>
              Refund eligibility and the current refund window are described in our{' '}
              <Link to="/refund-policy" className="font-medium text-brand-700 hover:underline dark:text-brand-300">
                refund policy
              </Link>
              . The policy page reflects the platform setting configured by our team.
            </p>
          </LegalSection>

          <LegalSection index={6} id="terms-content" title="7. Content ownership">
            <p>
              Course materials, artwork and platform content belong to SkillsTree or our instructors. You may view them
              for personal learning and may not copy, resell or publicly republish them without written permission.
            </p>
          </LegalSection>

          <LegalSection index={7} id="terms-changes" title="8. Changes and contact">
            <p>
              We may revise these terms to reflect new features or legal requirements. Questions about these terms can
              be sent through our{' '}
              <Link to="/contact" className="font-medium text-brand-700 hover:underline dark:text-brand-300">contact page</Link>.
            </p>
          </LegalSection>
        </Card>
      </div>
    </div>
  );
}
