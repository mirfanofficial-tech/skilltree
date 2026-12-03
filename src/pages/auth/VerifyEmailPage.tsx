import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Loader2, MailCheck } from 'lucide-react';
import { buttonClasses } from '@/components/ui/Button';
import { Card, CardBody } from '@/components/ui/Card';
import { useAuth } from '@/hooks/useAuth';
import { authService } from '@/services/authService';
import { errorMessage } from '@/services/errors';
import { notify } from '@/utils/toast';

type VerifyStatus = 'loading' | 'success' | 'error';

export default function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? undefined;
  const { refreshUser } = useAuth();
  const [status, setStatus] = useState<VerifyStatus>('loading');
  const [message, setMessage] = useState('');
  const started = useRef(false);

  useEffect(() => {
    // StrictMode can run effects twice in development; only verify once per mount.
    if (started.current) return undefined;
    started.current = true;
    let active = true;

    const verify = async () => {
      try {
        await authService.verifyEmail(token);
        await refreshUser();
        if (active) {
          setStatus('success');
          setMessage('Your email address has been verified. You are all set.');
        }
      } catch (error) {
        const text = errorMessage(error);
        if (active) {
          setStatus('error');
          setMessage(text);
          notify.error(text);
        }
      }
    };

    void verify();
    return () => {
      active = false;
    };
  }, [token, refreshUser]);

  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4 py-12 sm:px-6">
      <Card className="w-full max-w-md">
        <CardBody className="p-6 text-center sm:p-8">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 text-brand-600 dark:bg-brand-950 dark:text-brand-300">
            <MailCheck className="h-6 w-6" aria-hidden="true" />
          </span>

          {status === 'loading' && (
            <div role="status" aria-live="polite" className="mt-5">
              <Loader2 className="mx-auto h-6 w-6 animate-spin text-brand-600 dark:text-brand-400" aria-hidden="true" />
              <h1 className="mt-4 text-xl font-bold text-slate-900 dark:text-white">Verifying your email…</h1>
              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">This will only take a moment.</p>
            </div>
          )}

          {status === 'success' && (
            <div role="status" aria-live="polite">
              <span className="mx-auto mt-5 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-300">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </span>
              <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Email verified</h1>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{message}</p>
              <div className="mt-7 grid gap-2">
                <Link to="/dashboard" className={buttonClasses('primary', 'md')}>Go to dashboard</Link>
                <Link to="/login" className={buttonClasses('outline', 'md')}>Go to login</Link>
              </div>
            </div>
          )}

          {status === 'error' && (
            <div role="alert">
              <span className="mx-auto mt-5 flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600 dark:bg-rose-950 dark:text-rose-300">
                <AlertTriangle className="h-6 w-6" aria-hidden="true" />
              </span>
              <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">We could not verify your email</h1>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{message}</p>
              <div className="mt-7 grid gap-2">
                <Link to="/contact?subject=Resend%20verification%20email" className={buttonClasses('primary', 'md')}>
                  Resend verification email
                </Link>
                <Link to="/login" className={buttonClasses('outline', 'md')}>Go to login</Link>
              </div>
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
