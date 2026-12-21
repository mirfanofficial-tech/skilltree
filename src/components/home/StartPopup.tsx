import { useState, type FormEvent } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { errorMessage } from '@/services/errors';
import { notify } from '@/utils/toast';
import { FormField, Input, Textarea } from '@/components/ui/FormField';

export interface StartPopupData {
  name: string;
  age: string;
  whatsapp: string;
  profession: string;
  message: string;
}

interface StartPopupProps {
  /** Controlled open state from parent */
  open?: boolean;
  /** Called when the form is submitted */
  onSubmit: (data: StartPopupData) => Promise<void>;
  /** Called when the user closes the popup */
  onClose: () => void;
}

const emptyForm: StartPopupData = {
  name: '',
  age: '',
  whatsapp: '',
  profession: '',
  message: '',
};

/** Collects a little context so the team can point a visitor at the right bundle. */
export function StartPopup({ open = true, onSubmit, onClose }: StartPopupProps) {
  const [form, setForm] = useState<StartPopupData>(emptyForm);
  const [touched, setTouched] = useState(false);
  const [sending, setSending] = useState(false);

  const update = (field: keyof StartPopupData) => (event: { target: { value: string } }) =>
    setForm((current) => ({ ...current, [field]: event.target.value }));

  const phoneMissing = form.whatsapp.replace(/\D/g, '').length < 7;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setTouched(true);
    if (!form.name.trim() || phoneMissing) return;
    setSending(true);
    try {
      await onSubmit({ ...form, name: form.name.trim() });
      setForm(emptyForm);
      setTouched(false);
      onClose();
    } catch (error) {
      notify.error(errorMessage(error));
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Not sure where to start?"
      description="Tell us a bit about yourself and we'll help you find the right bundle."
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Full name" htmlFor="start-name" required>
            <Input
              id="start-name"
              type="text"
              name="name"
              autoComplete="name"
              placeholder="e.g. Ayesha Khan"
              value={form.name}
              onChange={update('name')}
              aria-invalid={touched && !form.name.trim()}
              aria-describedby={touched && !form.name.trim() ? 'start-name-error' : undefined}
              required
            />
            {touched && !form.name.trim() && (
              <p id="start-name-error" role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                Please enter your name.
              </p>
            )}
          </FormField>
          <FormField label="Age" htmlFor="start-age">
            <Input
              id="start-age"
              type="number"
              name="age"
              min={16}
              max={100}
              step={1}
              placeholder="18"
              value={form.age}
              onChange={update('age')}
            />
          </FormField>
          <FormField label="WhatsApp number" htmlFor="start-whatsapp" required>
            <Input
              id="start-whatsapp"
              type="tel"
              name="whatsapp"
              autoComplete="tel"
              inputMode="tel"
              placeholder="+92 300 1234567"
              value={form.whatsapp}
              onChange={update('whatsapp')}
              aria-invalid={touched && phoneMissing}
              aria-describedby={touched && phoneMissing ? 'start-whatsapp-error' : undefined}
              required
            />
            {touched && phoneMissing && (
              <p id="start-whatsapp-error" role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                Please enter the number our team can reach you on.
              </p>
            )}
          </FormField>
          <FormField label="Current profession" htmlFor="start-profession">
            <Input
              id="start-profession"
              type="text"
              name="profession"
              placeholder="Student, teacher, freelancer…"
              value={form.profession}
              onChange={update('profession')}
            />
          </FormField>
        </div>
        <FormField label="What brings you to SkillsTree?" htmlFor="start-message">
          <Textarea
            id="start-message"
            name="message"
            rows={4}
            placeholder="Any specific goals or skills you want to learn?"
            value={form.message}
            onChange={update('message')}
          />
        </FormField>
        <div className="flex justify-end gap-3 pt-2">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Close
          </Button>
          <Button type="submit" variant="primary" size="sm" loading={sending}>
            Get started
          </Button>
        </div>
      </form>
    </Modal>
  );
}
