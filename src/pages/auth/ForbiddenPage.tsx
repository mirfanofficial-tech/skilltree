import { Link } from 'react-router-dom';
import { ArrowLeft, LayoutDashboard, ShieldAlert } from 'lucide-react';
import { buttonClasses } from '@/components/ui/Button';
import { Card, CardBody } from '@/components/ui/Card';

export default function ForbiddenPage() {
  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4 py-12 sm:px-6">
      <Card className="w-full max-w-lg">
        <CardBody className="p-8 text-center sm:p-10">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 dark:bg-amber-950 dark:text-amber-300">
            <ShieldAlert className="h-7 w-7" aria-hidden="true" />
          </span>
          <p className="mt-6 text-5xl font-bold tracking-tight text-amber-600 dark:text-amber-400">403</p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">You do not have access to this page</h1>
          <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-slate-500 dark:text-slate-400">
            Your account does not have the role required here. Head to your dashboard or explore the public catalog
            instead.
          </p>
          <div className="mt-8 grid gap-2 sm:grid-cols-2">
            <Link to="/dashboard" className={buttonClasses('primary', 'md')}>
              <LayoutDashboard className="h-4 w-4" aria-hidden="true" /> Go to dashboard
            </Link>
            <Link to="/" className={buttonClasses('outline', 'md')}>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back home
            </Link>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
