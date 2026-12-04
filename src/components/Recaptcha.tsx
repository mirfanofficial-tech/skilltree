import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { catalogService } from '@/services/catalogService';
import { useTheme } from '@/hooks/useTheme';

interface Grecaptcha {
  render: (element: HTMLElement, options: Record<string, unknown>) => number;
}

declare global {
  interface Window {
    grecaptcha?: Grecaptcha;
    onRecaptchaReady?: () => void;
  }
}

let loading: Promise<Grecaptcha> | null = null;

/** Google's script is fetched only on pages that actually show a captcha. */
function loadRecaptcha(): Promise<Grecaptcha> {
  loading ??= new Promise((resolve, reject) => {
    window.onRecaptchaReady = () => resolve(window.grecaptcha!);
    const script = document.createElement('script');
    script.src = 'https://www.google.com/recaptcha/api.js?onload=onRecaptchaReady&render=explicit';
    script.async = true;
    script.onerror = () => {
      loading = null;
      script.remove();
      reject(new Error('blocked'));
    };
    document.head.appendChild(script);
  });
  return loading;
}

export function Recaptcha({ siteKey, onToken }: { siteKey: string; onToken: (token: string) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const report = useRef(onToken);
  report.current = onToken;
  const { theme } = useTheme();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const container = host.current;
    if (!container) return;
    let active = true;
    const slot = document.createElement('div');
    container.replaceChildren(slot);
    report.current('');
    loadRecaptcha()
      .then((grecaptcha) => {
        if (!active) return;
        grecaptcha.render(slot, {
          sitekey: siteKey,
          theme,
          size: window.innerWidth < 360 ? 'compact' : 'normal',
          callback: (token: string) => report.current(token),
          'expired-callback': () => report.current(''),
          'error-callback': () => report.current(''),
        });
      })
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [siteKey, theme]);

  return (
    <div>
      <div ref={host} className="min-h-[78px]" />
      {failed && (
        <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
          The captcha did not load. Check your connection or content blocker, then reload the page.
        </p>
      )}
    </div>
  );
}

/** Everything a form needs: the widget, the token to send and a way to start over. */
export function useCaptcha() {
  const { data } = useQuery({ queryKey: ['settings', 'public'], queryFn: catalogService.publicSettings });
  const siteKey = data?.captchaSiteKey ?? null;
  const [token, setToken] = useState('');
  const [attempt, setAttempt] = useState(0);
  // A token works once, so a failed submission needs a fresh widget.
  const reset = useCallback(() => setAttempt((value) => value + 1), []);

  return {
    token,
    missing: Boolean(siteKey) && !token,
    reset,
    widget: siteKey ? <Recaptcha key={attempt} siteKey={siteKey} onToken={setToken} /> : null,
  };
}
