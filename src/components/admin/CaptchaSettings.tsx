import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Recaptcha } from '@/components/Recaptcha';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Checkbox, FormField, Input } from '@/components/ui/FormField';
import { InfoNote } from '@/components/ui/Misc';
import { ErrorState } from '@/components/ui/States';
import { adminService } from '@/services/adminService';
import { errorMessage } from '@/services/errors';
import { notify } from '@/utils/toast';

/** Super admin card: reCAPTCHA keys for the sign-in and sign-up forms. */
export function CaptchaSettings() {
  const queryClient = useQueryClient();
  const saved = useQuery({ queryKey: ['admin', 'captcha'], queryFn: adminService.captcha });
  const [enabled, setEnabled] = useState(false);
  const [siteKey, setSiteKey] = useState('');
  const [secretKey, setSecretKey] = useState('');
  const [token, setToken] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!saved.data) return;
    setEnabled(saved.data.enabled);
    setSiteKey(saved.data.siteKey);
    setSecretKey('');
  }, [saved.data]);

  const save = useMutation({
    mutationFn: adminService.saveCaptcha,
    onSuccess: async (data) => {
      notify.success(data.enabled ? 'Captcha is on for sign-in and sign-up.' : 'Captcha settings saved. It is off.');
      queryClient.setQueryData(['admin', 'captcha'], data);
      setAttempt((value) => value + 1);
      await queryClient.invalidateQueries({ queryKey: ['settings', 'public'] });
    },
    onError: (error) => {
      notify.error(errorMessage(error));
      setAttempt((value) => value + 1);
    },
  });

  const key = siteKey.trim();
  // Google's keys are 40 characters; wait for a whole one before drawing the widget.
  const testable = enabled && key.length >= 40;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (enabled && !key) notify.error('Enter the site key.');
    else if (enabled && !secretKey.trim() && !saved.data?.hasSecret) notify.error('Enter the secret key.');
    else if (enabled && !token) notify.error('Tick the test captcha below first.');
    else save.mutate({ enabled, siteKey: key, secretKey: secretKey.trim(), captchaToken: token });
  };

  return (
    <Card>
      <CardHeader title="Google reCAPTCHA" description="Ask visitors to pass a captcha when they sign in or sign up." />
      <CardBody>
        {saved.isError ? (
          <ErrorState message={errorMessage(saved.error)} onRetry={() => void saved.refetch()} />
        ) : (
          <form className="max-w-xl space-y-4" onSubmit={submit} noValidate>
            <InfoNote>
              Create keys in the Google reCAPTCHA admin console. Choose reCAPTCHA v2, "I'm not a robot" checkbox,
              and add this site's domain ({window.location.hostname}).
            </InfoNote>
            {saved.data?.disabledByServer && (
              <InfoNote tone="warning">The server has captcha switched off with CAPTCHA_DISABLED.</InfoNote>
            )}
            <FormField label="Site key" htmlFor="captcha-site">
              <Input id="captcha-site" autoComplete="off" value={siteKey} onChange={(e) => setSiteKey(e.target.value)} />
            </FormField>
            <FormField
              label="Secret key"
              htmlFor="captcha-secret"
              hint={saved.data?.hasSecret ? 'A secret is saved. Leave blank to keep it.' : 'Stored encrypted and never shown again.'}
            >
              <Input
                id="captcha-secret"
                type="password"
                autoComplete="new-password"
                value={secretKey}
                onChange={(e) => setSecretKey(e.target.value)}
              />
            </FormField>
            <Checkbox label="Require captcha at sign-in and sign-up" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
            {testable && (
              <div className="space-y-2">
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Tick this test captcha, then save. It proves the keys work before anyone depends on them.
                </p>
                <Recaptcha key={`${key}-${attempt}`} siteKey={key} onToken={setToken} />
              </div>
            )}
            <Button type="submit" loading={save.isPending}>
              Save captcha settings
            </Button>
          </form>
        )}
      </CardBody>
    </Card>
  );
}
