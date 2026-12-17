/**
 * Platform settings form plus the demo-data danger zone.
 */
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { useFieldArray, useForm } from 'react-hook-form';
import { z } from 'zod';
import { Save, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardFooter, CardHeader } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Checkbox, FormField, Input } from '@/components/ui/FormField';
import { InfoNote, PageHeader } from '@/components/ui/Misc';
import { ErrorState, PageLoading } from '@/components/ui/States';
import { adminService } from '@/services/adminService';
import { errorMessage } from '@/services/errors';
import type { Settings } from '@/types';
import { paymentMethodShortLabel } from '@/utils/payment';
import { notify } from '@/utils/toast';
import { CaptchaSettings } from '@/components/admin/CaptchaSettings';
import { useAuth } from '@/hooks/useAuth';

const settingsSchema = z.object({
  defaultCommissionPercent: z
    .number({ invalid_type_error: 'Enter a number.' })
    .min(0, 'Commission cannot be negative.')
    .max(100, 'Commission cannot exceed 100%.'),
  refundWindowDays: z
    .number({ invalid_type_error: 'Enter a number.' })
    .int('Use whole days.')
    .min(0, 'Refund window cannot be negative.')
    .max(365, 'Refund window cannot exceed 365 days.'),
  minimumPayout: z
    .number({ invalid_type_error: 'Enter a number.' })
    .min(0, 'Minimum payout cannot be negative.'),
  deliveryFee: z
    .number({ invalid_type_error: 'Enter a number.' })
    .min(0, 'Delivery charge cannot be negative.'),
  currency: z
    .string()
    .min(3, 'Use a 3-letter currency code.')
    .max(3, 'Use a 3-letter currency code.')
    .regex(/^[A-Za-z]{3}$/, 'Use a 3-letter code such as USD.'),
  supportEmail: z.string().email('Enter a valid support email.'),
  paymentMethods: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      type: z.union([
        z.literal('gateway'),
        z.literal('jazzcash'),
        z.literal('easypaisa'),
        z.literal('bank_transfer'),
      ]),
      enabled: z.boolean(),
      description: z.string().optional(),
      accountName: z.string().trim().max(80, 'Use at most 80 characters.').optional(),
      accountNumber: z.string().trim().max(60, 'Use at most 60 characters.').optional(),
      bankName: z.string().trim().max(80, 'Use at most 80 characters.').optional(),
    }),
  ),
});
type SettingsForm = z.infer<typeof settingsSchema>;

const emptySettings: SettingsForm = {
  defaultCommissionPercent: 0,
  refundWindowDays: 0,
  minimumPayout: 0,
  deliveryFee: 0,
  currency: 'USD',
  supportEmail: '',
  paymentMethods: [],
};

export default function AdminSettingsPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [confirmReset, setConfirmReset] = useState(false);

  const settingsQuery = useQuery({
    queryKey: ['admin', 'settings'],
    queryFn: () => adminService.settings(),
  });

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<SettingsForm>({
    resolver: zodResolver(settingsSchema),
    defaultValues: emptySettings,
    mode: 'onBlur',
  });

  const { fields } = useFieldArray({ control, name: 'paymentMethods' });

  // Repopulate the form whenever the server settings change (including after a reset).
  useEffect(() => {
    if (settingsQuery.data) reset(settingsQuery.data);
  }, [settingsQuery.data, reset]);

  const saveMutation = useMutation({
    mutationFn: (payload: Settings) => adminService.updateSettings(payload),
    onSuccess: (data) => {
      notify.success('Settings saved.');
      queryClient.setQueryData(['admin', 'settings'], data);
      void queryClient.invalidateQueries({ queryKey: ['admin'] });
      reset(data);
    },
    onError: (error) => notify.error(errorMessage(error)),
  });

  const resetDemoMutation = useMutation({
    mutationFn: () => adminService.resetDemo(),
    onSuccess: async () => {
      notify.success('Demo data restored.');
      setConfirmReset(false);
      await queryClient.invalidateQueries({ queryKey: ['admin'] });
    },
    onError: (error) => notify.error(errorMessage(error)),
  });

  const header = (
    <PageHeader
      eyebrow="Administration"
      title="Settings"
      description="Configure commissions, refunds, payouts, currency and checkout methods."
    />
  );

  if (settingsQuery.isLoading) {
    return (
      <div className="space-y-6">
        {header}
        <PageLoading label="Loading settings" />
      </div>
    );
  }

  if (settingsQuery.isError) {
    return (
      <div className="space-y-6">
        {header}
        <ErrorState message={errorMessage(settingsQuery.error)} onRetry={() => void settingsQuery.refetch()} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {header}

      <form
        className="space-y-6"
        noValidate
        onSubmit={handleSubmit((values) => {
          saveMutation.mutate({ ...values, currency: values.currency.toUpperCase() });
        })}
      >
        <Card>
          <CardHeader title="General" description="Defaults applied to new packages and payouts." />
          <CardBody>
            <div className="grid gap-5 sm:grid-cols-2">
              <FormField
                label="Default commission (%)"
                htmlFor="default-commission"
                required
                error={errors.defaultCommissionPercent?.message}
                hint="New packages start with this rate; existing packages keep their own."
              >
                <Input
                  id="default-commission"
                  type="number"
                  min={0}
                  max={100}
                  step="0.01"
                  {...register('defaultCommissionPercent', { valueAsNumber: true })}
                />
              </FormField>
              <FormField
                label="Refund window (days)"
                htmlFor="refund-window"
                required
                error={errors.refundWindowDays?.message}
                hint="How long customers have to request a refund."
              >
                <Input
                  id="refund-window"
                  type="number"
                  min={0}
                  max={365}
                  step={1}
                  {...register('refundWindowDays', { valueAsNumber: true })}
                />
              </FormField>
              <FormField
                label="Minimum payout"
                htmlFor="minimum-payout"
                required
                error={errors.minimumPayout?.message}
                hint="Affiliates must reach this amount before withdrawing."
              >
                <Input
                  id="minimum-payout"
                  type="number"
                  min={0}
                  step="0.01"
                  {...register('minimumPayout', { valueAsNumber: true })}
                />
              </FormField>
              <FormField
                label="Shop delivery charge"
                htmlFor="delivery-fee"
                required
                error={errors.deliveryFee?.message}
                hint="Charged once on every shop order, whatever it contains. Use 0 for free delivery."
              >
                <Input id="delivery-fee" type="number" min={0} step="0.01" {...register('deliveryFee', { valueAsNumber: true })} />
              </FormField>
              <FormField label="Currency" htmlFor="currency" required error={errors.currency?.message} hint="ISO code, e.g. USD.">
                <Input
                  id="currency"
                  type="text"
                  maxLength={3}
                  placeholder="USD"
                  {...register('currency')}
                />
              </FormField>
              <FormField
                label="Support email"
                htmlFor="support-email"
                required
                error={errors.supportEmail?.message}
                className="sm:col-span-2"
              >
                <Input id="support-email" type="email" {...register('supportEmail')} />
              </FormField>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Payment methods"
            description="Choose the checkout options and the accounts buyers send money to."
          />
          <CardBody className="space-y-3">
            {fields.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">No payment methods configured.</p>
            ) : (
              fields.map((field, index) => (
                <div
                  key={field.id}
                  className="space-y-4 rounded-xl border border-slate-200 p-4 dark:border-slate-800"
                >
                  {/* Hidden fields preserve the method metadata while the checkbox controls enabled state. */}
                  <input type="hidden" {...register(`paymentMethods.${index}.id`)} />
                  <input type="hidden" {...register(`paymentMethods.${index}.name`)} />
                  <input type="hidden" {...register(`paymentMethods.${index}.type`)} />
                  <input type="hidden" {...register(`paymentMethods.${index}.description`)} />
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <Checkbox
                      label={field.name}
                      {...register(`paymentMethods.${index}.enabled`)}
                    />
                    <p className="ml-6 mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {field.description || 'No description provided.'}
                    </p>
                  </div>
                  <span className="ml-6 shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 sm:ml-0 dark:bg-slate-800 dark:text-slate-300">
                    {paymentMethodShortLabel(field.type)}
                  </span>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {(
                      [
                        ...(field.type === 'bank_transfer' ? [['bankName', 'Bank name'] as const] : []),
                        ['accountName', 'Account title'] as const,
                        ['accountNumber', field.type === 'bank_transfer' ? 'Account number or IBAN' : 'Mobile account number'] as const,
                      ]
                    )
                      .filter(() => field.type !== 'gateway')
                      .map(([name, label]) => (
                      <FormField
                        key={name}
                        label={label}
                        htmlFor={`${field.type}-${name}`}
                        error={errors.paymentMethods?.[index]?.[name]?.message}
                      >
                        <Input id={`${field.type}-${name}`} {...register(`paymentMethods.${index}.${name}`)} />
                      </FormField>
                    ))}
                  </div>
                </div>
              ))
            )}
            <InfoNote>
              Buyers see these accounts at checkout once an account number is filled in. Turning off every method
              prevents new checkout submissions.
            </InfoNote>
          </CardBody>
          <CardFooter className="flex justify-end">
            <Button type="submit" loading={saveMutation.isPending}>
              <Save className="h-4 w-4" aria-hidden="true" /> Save settings
            </Button>
          </CardFooter>
        </Card>
      </form>

      {user?.isSuperAdmin && <CaptchaSettings />}

      <Card className="border-rose-200 dark:border-rose-900">
        <CardHeader
          title="Danger zone"
          description="Reset all demo records to their original seed data. This cannot be undone."
        />
        <CardBody className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-300">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" aria-hidden="true" />
            Users, orders, payouts and audit logs will be replaced with the original demo dataset.
          </p>
          <Button variant="danger" onClick={() => setConfirmReset(true)}>
            Reset demo data
          </Button>
        </CardBody>
      </Card>

      <ConfirmDialog
        open={confirmReset}
        title="Reset demo data?"
        message="Every admin change made in this demo will be discarded and the original seed data restored. Continue?"
        confirmLabel="Reset everything"
        tone="danger"
        loading={resetDemoMutation.isPending}
        onConfirm={() => resetDemoMutation.mutate()}
        onCancel={() => setConfirmReset(false)}
      />
    </div>
  );
}
