import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { FormField, Input } from '@/components/ui/FormField';
import { errorMessage } from '@/services/errors';
import { orderService } from '@/services/orderService';
import { formatCurrency } from '@/utils/format';

export interface AppliedDiscount {
  code: string;
  amount: number;
  total: number;
}

type State = { status: 'idle' } | { status: 'checking' } | { status: 'invalid'; message: string };

/** A discount code box with an Apply button. The server checks the code again when the order is placed. */
export function DiscountField({
  packageId,
  price,
  currency,
  applied,
  onApplied,
}: {
  packageId: string;
  price: number;
  currency: string;
  applied: AppliedDiscount | null;
  onApplied: (discount: AppliedDiscount | null) => void;
}) {
  const [code, setCode] = useState('');
  const [state, setState] = useState<State>({ status: 'idle' });

  const apply = async () => {
    const value = code.trim();
    if (!value) {
      onApplied(null);
      setState({ status: 'idle' });
      return;
    }
    setState({ status: 'checking' });
    try {
      const result = await orderService.checkDiscount(value, packageId);
      if (result.valid) {
        onApplied({ code: result.code ?? value.toUpperCase(), amount: result.discount ?? 0, total: result.total ?? price });
        setState({ status: 'idle' });
        return;
      }
      onApplied(null);
      setState({ status: 'invalid', message: result.message });
    } catch (error) {
      onApplied(null);
      setState({ status: 'invalid', message: errorMessage(error) });
    }
  };

  return (
    <div>
      <FormField label="Discount code (optional)" htmlFor="checkout-discount">
        <div className="flex gap-2">
          <Input
            id="checkout-discount"
            autoComplete="off"
            autoCapitalize="characters"
            placeholder="e.g. WELCOME10"
            value={code}
            onChange={(event) => {
              setCode(event.target.value);
              onApplied(null);
              setState({ status: 'idle' });
            }}
          />
          <Button type="button" variant="outline" loading={state.status === 'checking'} onClick={() => void apply()}>
            Apply
          </Button>
        </div>
      </FormField>
      {applied && (
        <p className="mt-2 text-sm text-emerald-700 dark:text-emerald-400">
          Discount applied: {formatCurrency(price, currency)} − {formatCurrency(applied.amount, currency)} ={' '}
          <strong>{formatCurrency(applied.total, currency)}</strong>
        </p>
      )}
      {state.status === 'invalid' && (
        <p role="alert" className="mt-2 text-sm text-rose-600 dark:text-rose-400">
          {state.message}
        </p>
      )}
    </div>
  );
}
