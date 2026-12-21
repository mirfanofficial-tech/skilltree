import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowRight, Clock, Mail, MessageCircle, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardBody } from '@/components/ui/Card';
import { FormField, Input, Textarea } from '@/components/ui/FormField';
import { InfoNote, PageHeader } from '@/components/ui/Misc';
import { catalogService } from '@/services/catalogService';
import { errorMessage } from '@/services/errors';
import { notify } from '@/utils/toast';

const contactSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your name (at least 2 characters).'),
  email: z.string().trim().email('Enter a valid email address.'),
  subject: z.string().trim().max(120, 'Please keep the subject under 120 characters.').optional(),
  message: z.string().trim().min(10, 'Please tell us a little more (at least 10 characters).'),
});

type ContactValues = z.infer<typeof contactSchema>;

export default function ContactPage() {
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ContactValues>({
    resolver: zodResolver(contactSchema),
    defaultValues: { name: '', email: '', subject: '', message: '' },
  });

  const onSubmit = async (values: ContactValues) => {
    try {
      const response = await catalogService.contact(values);
      notify.success(response.message || 'Thanks! Your message has been sent.');
      reset();
    } catch (error) {
      const message = errorMessage(error);
      setError('root', { message });
      notify.error(message);
    }
  };

  return (
    <div className="container-page py-12 sm:py-16">
      <PageHeader
        eyebrow="Contact"
        title="We would love to help"
        description="Questions about a package, an order or your learning? Send us a note and our team will get back to you."
      />

      <div className="mt-8 grid gap-8 lg:grid-cols-[1.4fr_1fr]">
        {/* ---------- Contact form ---------- */}
        <Card>
          <CardBody className="p-6 sm:p-8">
            <h2 className="text-lg font-bold text-ink-950 dark:text-white">Send a message</h2>
            <p className="mt-1 text-sm text-ink-500 dark:text-ink-400">
              Fields marked with an asterisk are required.
            </p>

            <form className="mt-6 space-y-5" onSubmit={handleSubmit(onSubmit)} noValidate>
              <div className="grid gap-5 sm:grid-cols-2">
                <FormField label="Your name" htmlFor="contact-name" required error={errors.name?.message}>
                  <Input id="contact-name" autoComplete="name" placeholder="Alex Morgan" {...register('name')} />
                </FormField>
                <FormField label="Email address" htmlFor="contact-email" required error={errors.email?.message}>
                  <Input id="contact-email" type="email" autoComplete="email" placeholder="you@example.com" {...register('email')} />
                </FormField>
              </div>
              <FormField label="Subject" htmlFor="contact-subject" hint="Optional — what is this about?" error={errors.subject?.message}>
                <Input id="contact-subject" placeholder="Question about a package" {...register('subject')} />
              </FormField>
              <FormField label="Message" htmlFor="contact-message" required error={errors.message?.message}>
                <Textarea
                  id="contact-message"
                  rows={6}
                  placeholder="Tell us what you are trying to learn or what happened…"
                  {...register('message')}
                />
              </FormField>

              {errors.root?.message && (
                <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
                  {errors.root.message}
                </p>
              )}

              <Button type="submit" loading={isSubmitting}>
                Send message
              </Button>
            </form>
          </CardBody>
        </Card>

        {/* ---------- Contact details & quick links ---------- */}
        <div className="space-y-5">
          <Card>
            <CardBody className="p-6">
              <h2 className="text-lg font-bold text-ink-950 dark:text-white">Reach us directly</h2>
              <ul className="mt-5 space-y-4 text-sm">
                <li className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-950 dark:text-brand-300">
                    <Mail className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span>
                    <span className="block font-medium text-ink-700 dark:text-ink-200">Email</span>
                    <a href="mailto:support@skillstree.online" className="text-brand-700 hover:underline dark:text-brand-300">
                      support@skillstree.online
                    </a>
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-950 dark:text-brand-300">
                    <Clock className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span>
                    <span className="block font-medium text-ink-700 dark:text-ink-200">Response time</span>
                    <span className="text-ink-500 dark:text-ink-400">Within two business days</span>
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-950 dark:text-brand-300">
                    <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span>
                    <span className="block font-medium text-ink-700 dark:text-ink-200">Best for</span>
                    <span className="text-ink-500 dark:text-ink-400">Packages, orders, referrals and access issues</span>
                  </span>
                </li>
              </ul>
            </CardBody>
          </Card>

          <Card>
            <CardBody className="p-6">
              <h2 className="text-lg font-bold text-ink-950 dark:text-white">Quick answers</h2>
              <ul className="mt-4 space-y-3 text-sm">
                <li><Link to="/#faq" className="inline-flex items-center gap-1 text-brand-700 hover:underline dark:text-brand-300">Frequently asked questions <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" /></Link></li>
                <li><Link to="/packages" className="inline-flex items-center gap-1 text-brand-700 hover:underline dark:text-brand-300">Compare packages <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" /></Link></li>
                <li><Link to="/refund-policy" className="inline-flex items-center gap-1 text-brand-700 hover:underline dark:text-brand-300">Refund policy <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" /></Link></li>
                <li><Link to="/terms" className="inline-flex items-center gap-1 text-brand-700 hover:underline dark:text-brand-300">Terms of service <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" /></Link></li>
              </ul>
              <div className="mt-5">
                <InfoNote tone="info">
                  <ShieldCheck className="mr-1 inline h-4 w-4" aria-hidden="true" />
                  We never ask for your password in email. Keep your account details to yourself.
                </InfoNote>
              </div>
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
