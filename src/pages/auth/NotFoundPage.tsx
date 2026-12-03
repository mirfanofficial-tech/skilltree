import { Link } from 'react-router-dom';
import { ArrowLeft, Compass, Mail } from 'lucide-react';
import { buttonClasses } from '@/components/ui/Button';
import { Card, CardBody } from '@/components/ui/Card';

export default function NotFoundPage() {
  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4 py-12 sm:px-6">
      <Card className="w-full max-w-lg">
        <CardBody className="p-8 text-center sm:p-10">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 dark:bg-brand-950 dark:text-brand-300">
            <Compass className="h-7 w-7" aria-hidden="true" />
          </span>
          <p className="mt-6 text-5xl font-bold tracking-tight text-brand-600 dark:text-brand-400">404</p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">We could not find that page</h1>
          <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-slate-500 dark:text-slate-400">
            The link may be outdated, or the page may have moved. Let us get you back to something useful.
          </p>
          <div className="mt-8 grid gap-2 sm:grid-cols-2">
            <Link to="/" className={buttonClasses('primary', 'md')}>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back home
            </Link>
            <Link to="/packages" className={buttonClasses('outline', 'md')}>Browse packages</Link>
          </div>
          <p className="mt-5 text-xs text-slate-500 dark:text-slate-400">
            Need a hand?{' '}
            <Link to="/contact" className="inline-flex items-center gap-1 font-medium text-brand-700 hover:underline dark:text-brand-300">
              <Mail className="h-3.5 w-3.5" aria-hidden="true" /> Contact support
            </Link>
          </p>
        </CardBody>
      </Card>
    </div>
  );
}
