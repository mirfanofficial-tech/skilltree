/** Where the payment page sends the buyer back to. Asks the server whether the payment went through. */
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, Clock, Loader2 } from 'lucide-react';
import { Button, buttonClasses } from '@/components/ui/Button';
import { InfoNote } from '@/components/ui/Misc';
import { paymentService } from '@/services/paymentService';

type Phase = 'checking' | 'paid' | 'waiting';
const TRIES = 6;
const PAUSE_MS = 3000;

export default function PaymentReturnPage() {
  const { kind, ref = '' } = useParams<{ kind: string; ref: string }>();
  const shop = kind === 'shop';
  const [phase, setPhase] = useState<Phase>('checking');
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (kind !== 'shop' && kind !== 'package') return;
    let stopped = false;
    setPhase('checking');
    (async () => {
      // The payment page can send the buyer back a moment before the bank has finished.
      for (let attempt = 0; attempt < TRIES && !stopped; attempt += 1) {
        try {
          const result = await paymentService.confirm(kind, ref);
          if (result.paid) {
            if (!stopped) setPhase('paid');
            return;
          }
        } catch {
          // Try again; a network hiccup should not look like a failed payment.
        }
        await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
      }
      if (!stopped) setPhase('waiting');
    })();
    return () => {
      stopped = true;
    };
  }, [kind, ref, round]);

  if (kind !== 'shop' && kind !== 'package') {
    return (
      <div className="container-page max-w-xl py-14">
        <InfoNote tone="warning">This payment link is not valid.</InfoNote>
      </div>
    );
  }

  return (
    <div className="container-page max-w-xl py-14 text-center" aria-live="polite">
      {phase === 'checking' && (
        <>
          <Loader2 className="mx-auto h-12 w-12 animate-spin text-brand-600" aria-hidden="true" />
          <h1 className="mt-4 font-display text-3xl font-semibold text-ink-950 dark:text-white">Checking your payment…</h1>
          <p className="mt-2 text-sm text-ink-600 dark:text-ink-300">Please wait a moment. Do not close this page.</p>
        </>
      )}
      {phase === 'paid' && (
        <>
          <CheckCircle2 className="mx-auto h-14 w-14 text-brand-600" aria-hidden="true" />
          <h1 className="mt-4 font-display text-3xl font-semibold text-ink-950 dark:text-white">Payment received</h1>
          <p className="mt-2 text-sm text-ink-600 dark:text-ink-300">
            {shop
              ? `Thank you. Your order ${ref} is confirmed and we will send it soon.`
              : 'Thank you. Your order is confirmed and your courses are unlocked.'}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {shop ? (
              <>
                <Link to={`/track-order?order=${encodeURIComponent(ref)}`} className={buttonClasses('primary', 'md')}>
                  Track this order
                </Link>
                <Link to="/shop" className={buttonClasses('outline', 'md')}>
                  Back to the shop
                </Link>
              </>
            ) : (
              <>
                <Link to="/dashboard/courses" className={buttonClasses('primary', 'md')}>
                  Go to my courses
                </Link>
                <Link to="/dashboard/orders" className={buttonClasses('outline', 'md')}>
                  My orders
                </Link>
              </>
            )}
          </div>
        </>
      )}
      {phase === 'waiting' && (
        <>
          <Clock className="mx-auto h-12 w-12 text-amber-500" aria-hidden="true" />
          <h1 className="mt-4 font-display text-3xl font-semibold text-ink-950 dark:text-white">Not paid yet</h1>
          <p className="mt-2 text-sm text-ink-600 dark:text-ink-300">
            We have not received this payment. If you paid a moment ago, check again. If you did not finish paying, you
            can pay again.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button type="button" onClick={() => setRound((value) => value + 1)}>
              Check again
            </Button>
            {shop ? (
              <Link to={`/track-order?order=${encodeURIComponent(ref)}`} className={buttonClasses('outline', 'md')}>
                Pay again
              </Link>
            ) : (
              <Link to="/packages" className={buttonClasses('outline', 'md')}>
                Back to packages
              </Link>
            )}
          </div>
        </>
      )}
    </div>
  );
}
