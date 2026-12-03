import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BadgeCheck, Clock3, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { FileUpload } from '@/components/ui/FileUpload';
import { FormField, Input } from '@/components/ui/FormField';
import { InfoNote } from '@/components/ui/Misc';
import { ErrorState, PageLoading } from '@/components/ui/States';
import { errorMessage } from '@/services/errors';
import { kycService } from '@/services/kycService';
import type { KycForm } from '@/types';
import { formatDate } from '@/utils/format';
import { notify } from '@/utils/toast';

const EMPTY: KycForm = {
  fullName: '',
  idNumber: '',
  dateOfBirth: '',
  phone: '',
  address: '',
  city: '',
  idFront: '',
  idBack: '',
  selfie: '',
};

const TEXT_FIELDS = [
  { name: 'fullName', label: 'Full name (as on CNIC)', maxLength: 120 },
  { name: 'idNumber', label: 'CNIC number', placeholder: '12345-1234567-1', maxLength: 15 },
  { name: 'dateOfBirth', label: 'Date of birth', type: 'date' },
  { name: 'phone', label: 'Mobile number', type: 'tel', maxLength: 20 },
  { name: 'address', label: 'Address', maxLength: 300 },
  { name: 'city', label: 'City', maxLength: 80 },
] as const;

const IMAGE_FIELDS = [
  { name: 'idFront', label: 'CNIC front' },
  { name: 'idBack', label: 'CNIC back' },
  { name: 'selfie', label: 'Selfie holding your CNIC' },
] as const;

function validate(form: KycForm) {
  const errors: Partial<Record<keyof KycForm, string>> = {};
  if (form.fullName.trim().length < 2) errors.fullName = 'Enter your full name.';
  if (!/^\d{5}-?\d{7}-?\d$/.test(form.idNumber.trim())) errors.idNumber = 'Enter a 13 digit CNIC number.';
  if (!form.dateOfBirth || new Date(form.dateOfBirth) >= new Date()) errors.dateOfBirth = 'Enter your date of birth.';
  if (form.phone.trim().length < 7) errors.phone = 'Enter your mobile number.';
  if (form.address.trim().length < 5) errors.address = 'Enter your address.';
  if (form.city.trim().length < 2) errors.city = 'Enter your city.';
  for (const field of IMAGE_FIELDS) {
    if (!form[field.name]) errors[field.name] = `Attach the ${field.label.toLowerCase()}.`;
  }
  return errors;
}

/** Identity verification tab: shows the form, the review state or the verified badge. */
export function KycPanel() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<KycForm>(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<keyof KycForm, string>>>({});
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ['kyc'], queryFn: kycService.mine });

  const submit = useMutation({
    mutationFn: kycService.submit,
    onSuccess: async () => {
      setForm(EMPTY);
      notify.success('Your documents were submitted for review.');
      await queryClient.invalidateQueries({ queryKey: ['kyc'] });
    },
    onError: (problem) => notify.error(errorMessage(problem)),
  });

  if (isLoading) return <PageLoading label="Loading verification status…" />;
  if (isError || !data) return <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} />;

  if (data.status === 'approved' || data.status === 'pending') {
    const approved = data.status === 'approved';
    return (
      <Card>
        <CardBody className="flex flex-col items-center gap-3 py-12 text-center">
          {approved ? (
            <BadgeCheck className="h-16 w-16 text-emerald-600" aria-hidden="true" />
          ) : (
            <Clock3 className="h-16 w-16 text-amber-500" aria-hidden="true" />
          )}
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
            {approved ? 'KYC Verified' : 'Verification under review'}
          </h2>
          <p className="max-w-md text-sm text-slate-500 dark:text-slate-400">
            {approved
              ? `Your identity was verified${data.reviewedAt ? ` on ${formatDate(data.reviewedAt)}` : ''}. You can request withdrawals.`
              : 'An administrator is checking your documents. Withdrawals unlock once they are approved.'}
          </p>
        </CardBody>
      </Card>
    );
  }

  const set = (name: keyof KycForm, value: string) => setForm((current) => ({ ...current, [name]: value }));
  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const found = validate(form);
    setErrors(found);
    if (Object.keys(found).length === 0) submit.mutate(form);
  };

  return (
    <Card>
      <CardHeader title="KYC verification" description="Required before you can withdraw your earnings." />
      <CardBody>
        <form className="space-y-5" onSubmit={onSubmit} noValidate>
          {data.status === 'rejected' && (
            <InfoNote tone="warning">
              <p className="font-semibold">Your last submission was not approved.</p>
              {data.note && <p className="mt-0.5">Reason: {data.note}</p>}
            </InfoNote>
          )}
          <InfoNote tone="info">
            <p className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              Your details and documents are stored encrypted and used only to verify your identity. Only
              administrators can view them.
            </p>
          </InfoNote>
          <div className="grid gap-4 sm:grid-cols-2">
            {TEXT_FIELDS.map((field) => (
              <FormField key={field.name} label={field.label} htmlFor={`kyc-${field.name}`} required error={errors[field.name]}>
                <Input
                  id={`kyc-${field.name}`}
                  type={'type' in field ? field.type : 'text'}
                  placeholder={'placeholder' in field ? field.placeholder : undefined}
                  maxLength={'maxLength' in field ? field.maxLength : undefined}
                  value={form[field.name]}
                  onChange={(event) => set(field.name, event.target.value)}
                />
              </FormField>
            ))}
          </div>
          <div className="grid gap-4 lg:grid-cols-3">
            {IMAGE_FIELDS.map((field) => (
              <div key={field.name}>
                <p className="mb-1.5 text-sm font-medium text-slate-700 dark:text-slate-200">{field.label} *</p>
                <FileUpload
                  label={field.label}
                  maxMegabytes={2}
                  value={form[field.name]}
                  onChange={(value) => set(field.name, value)}
                  error={errors[field.name]}
                  hint="JPG, PNG or WebP, up to 2 MB"
                />
              </div>
            ))}
          </div>
          <Button type="submit" loading={submit.isPending}>
            Submit for verification
          </Button>
        </form>
      </CardBody>
    </Card>
  );
}
