import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { SectionReveal } from '@/components/animation/SectionReveal';
import { buttonClasses } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { InfoNote, PageHeader } from '@/components/ui/Misc';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/States';
import { catalogService } from '@/services/catalogService';
import { errorMessage } from '@/services/errors';
import { formatDate } from '@/utils/format';

function LegalSection({ id, title, index, children }: { id: string; title: string; index: number; children: ReactNode }) {
  return (
    <SectionReveal index={index} id={id} className="scroll-mt-28 border-b border-ink-200/60 py-8 first:pt-0 last:border-0 last:pb-0 dark:border-ink-800">
      <h2 className="text-lg font-semibold tracking-tight text-ink-950 dark:text-white">{title}</h2>
      <div className="mt-3 space-y-3 text-sm leading-relaxed text-ink-600 dark:text-ink-300">{children}</div>
    </SectionReveal>
  );
}

export default function RefundPolicyPage() {
  // The window is admin-configurable, so it must come from the public settings endpoint.
  const settingsQuery = useQuery({
    queryKey: ['settings', 'public'],
    queryFn: () => catalogService.publicSettings(),
  });
  const settings = settingsQuery.data;

  return (
    <div className="container-page py-12 sm:py-16">
      <PageHeader
        eyebrow="Legal"
        title="Refund policy"
        description="When and how to request a refund for a SkillsTree package purchase."
      />
      <p className="mt-3 text-xs text-ink-500 dark:text-ink-400">Last updated {formatDate('2026-01-15')}</p>

      <div className="mt-8 grid gap-8 lg:grid-cols-[240px_1fr]">
        <nav aria-label="On this page" className="lg:sticky lg:top-24 lg:self-start">
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-ink-400">On this page</p>
            <ul className="mt-3 space-y-2 text-sm">
              {[
                ['refund-window', 'Refund window'],
                ['refund-eligibility', 'Eligibility'],
                ['refund-request', 'How to request'],
                ['refund-processing', 'Processing'],
                ['refund-affiliate', 'Affiliate commission'],
                ['refund-contact', 'Contact'],
              ].map(([id, label]) => (
                <li key={id}>
                  <a href={`#${id}`} className="text-brand-700 hover:underline dark:text-brand-300">{label}</a>
                </li>
              ))}
            </ul>
          </Card>
        </nav>

        <div className="space-y-6">
          {/* ---------- Configurable window ---------- */}
          <Card className="p-6 sm:p-8" aria-busy={settingsQuery.isLoading}>
            {settingsQuery.isLoading && (
              <div className="space-y-3" aria-live="polite">
                <Skeleton className="h-6 w-48" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-3/4" />
                <span className="sr-only">Loading refund policy settings…</span>
              </div>
            )}
            {settingsQuery.isError && (
              <ErrorState message={errorMessage(settingsQuery.error)} onRetry={() => void settingsQuery.refetch()} />
            )}
            {!settingsQuery.isLoading && !settingsQuery.isError && !settings && (
              <EmptyState
                title="Refund details are unavailable"
                description="We could not load the current refund window. Please contact support before submitting a request."
                action={<Link to="/contact" className={buttonClasses('primary', 'sm')}>Contact support</Link>}
              />
            )}
            {settings && (
              <InfoNote tone="info">
                <strong>Current refund window: {settings.refundWindowDays} days</strong> from the date of purchase.
                This value is managed by our team, so this page always shows the active policy.
              </InfoNote>
            )}
          </Card>

          <Card className="px-5 py-6 sm:px-8 sm:py-8">
            <LegalSection index={0} id="refund-window" title="1. Our refund window">
              <p>
                You may request a refund within {settings ? settings.refundWindowDays : 'the applicable'} days of your
                purchase. The exact number of days is shown above and is taken from our live platform settings.
              </p>
              <p>
                Requests made after that window cannot be approved through the standard process, but you are always
                welcome to contact us to discuss an exceptional circumstance.
              </p>
            </LegalSection>

            <LegalSection index={1} id="refund-eligibility" title="2. Eligibility">
              <p>
                Refunds are reviewed per order. We may decline a request where course content has been substantially
                consumed, where payment was reversed by your provider, or where the order has already been refunded.
              </p>
              <p>
                Free preview lessons do not require a purchase and are not refundable because no payment is taken for
                them.
              </p>
            </LegalSection>

            <LegalSection index={2} id="refund-request" title="3. How to request a refund">
              <p>
                Email our support team with your order number and a short explanation of your request. You can find
                your orders in your student dashboard. Please use the email address associated with your account so we
                can verify ownership.
              </p>
              <p>
                <Link to="/contact" className="font-medium text-brand-700 hover:underline dark:text-brand-300">
                  Open the contact form
                </Link>{' '}
                if you need help finding your order number.
              </p>
            </LegalSection>

            <LegalSection index={3} id="refund-processing" title="4. How refunds are processed">
              <p>
                Once approved, the refund is returned through the original payment method. Timing depends on your bank
                or payment provider. Orders paid by JazzCash, EasyPaisa or bank transfer are refunded to the account
                details we have on file.
              </p>
              <p>Course access may be removed when a refund is processed.</p>
            </LegalSection>

            <LegalSection index={4} id="refund-affiliate" title="5. Affiliate commissions">
              <p>
                If an order that generated a referral is refunded, the related single-level commission is reversed.
                This keeps the programme consistent: commission is paid on completed, non-refunded package sales only.
              </p>
            </LegalSection>

            <LegalSection index={5} id="refund-contact" title="6. Contact">
              <p>
                Questions about a refund or an order can be sent through our{' '}
                <Link to="/contact" className="font-medium text-brand-700 hover:underline dark:text-brand-300">contact page</Link>.
              </p>
            </LegalSection>
          </Card>
        </div>
      </div>
    </div>
  );
}
