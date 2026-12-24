/**
 * A salary payment or advance for one employee month. Rendered inside a `FormDialog` (it takes
 * `formId` and renders no actions). The parent adds the month and the advance flag; an edit
 * sends '' for a cleared reference or note so it is cleared.
 */
import { useEffect, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Field, FormErrorSummary, Input, Notice, Select, Textarea } from '../ui';
import { FORM_MODE, focusFirstError } from './formUx';
import { todayIso } from '../../reports/params';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import { AccountSelect } from '../accounts/AccountSelect';
import { useAccountChoice } from '../accounts/useAccountChoice';
import type { Payment } from '../../types';
import styles from './CashEntryForm.module.css';
import { FormDateInput } from './FormDateInput';

export interface SalaryPaymentValues {
  amount: number;
  date: string;
  method: Payment['method'];
  accountId: string;
  reference?: string;
  notes?: string;
}

interface SalaryPaymentFormProps {
  formId: string;
  /** Edit: the payment being changed */
  initial?: Payment;
  /** New payment: the amount to start from (what is due); an advance starts empty */
  defaultAmount?: number;
  onSubmit: (values: SalaryPaymentValues) => Promise<void>;
  onDirtyChange?: (dirty: boolean) => void;
}

const schema = z.object({
  amount: z.number({ error: 'Enter an amount' }).min(0.01, 'Amount must be positive'),
  date: z.string().min(1, 'Date is required'),
  method: z.enum(['cash', 'bank_transfer', 'upi', 'cheque', 'other']),
  reference: z.string().max(100),
  notes: z.string().max(1000),
});
type Values = z.infer<typeof schema>;

const LABELS: Record<string, string> = { amount: 'Amount', date: 'Date' };

export function SalaryPaymentForm({
  formId,
  initial,
  defaultAmount,
  onSubmit,
  onDirtyChange,
}: SalaryPaymentFormProps) {
  const { currentBusinessId } = useCurrentBusiness();
  const {
    register,
    control,
    handleSubmit,
    setFocus,
    formState: { errors, isDirty, submitCount },
  } = useForm<Values>({
    ...FORM_MODE,
    resolver: zodResolver(schema),
    defaultValues: {
      amount: initial?.amount ?? defaultAmount,
      date: initial?.date ? initial.date.slice(0, 10) : todayIso(),
      method: initial?.method ?? 'cash',
      reference: initial?.reference ?? '',
      notes: initial?.notes ?? '',
    },
  });

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  const method = useWatch({ control, name: 'method' });
  const account = useAccountChoice(currentBusinessId, method, initial?.accountId);
  const [accountError, setAccountError] = useState<string | undefined>();

  // One submit at a time: a double tap on a phone must not pay twice
  const busy = useRef(false);
  const submit = async (v: Values) => {
    if (busy.current) return;
    if (!account.accountId) {
      setAccountError('Choose an account');
      return;
    }
    setAccountError(undefined);
    busy.current = true;
    try {
      const text = (value: string) => value.trim() || (initial ? '' : undefined);
      await onSubmit({
        amount: v.amount,
        date: v.date,
        method: v.method,
        accountId: account.accountId,
        reference: text(v.reference),
        notes: text(v.notes),
      });
      account.remember(account.accountId);
    } finally {
      busy.current = false;
    }
  };

  return (
    <form
      id={formId}
      className={styles.form}
      onSubmit={handleSubmit(submit, e => focusFirstError(e, setFocus))}
      noValidate
    >
      <FormErrorSummary
        errors={errors}
        labels={LABELS}
        show={submitCount > 0}
        setFocus={setFocus}
      />

      <div className={styles.pair}>
        <Field label="Amount (₹)" required error={errors.amount?.message}>
          <Input
            mono
            type="number"
            step="0.01"
            inputMode="decimal"
            {...register('amount', { valueAsNumber: true })}
          />
        </Field>
        <Field label="Date" required error={errors.date?.message}>
          <FormDateInput control={control} name="date" clearable />
        </Field>
      </div>

      <div className={styles.pair}>
        <Field label="Method" required>
          <Select {...register('method')}>
            <option value="cash">Cash</option>
            <option value="bank_transfer">Bank transfer</option>
            <option value="upi">UPI</option>
            <option value="cheque">Cheque</option>
            <option value="other">Other</option>
          </Select>
        </Field>
        <AccountSelect
          accounts={account.accounts}
          value={account.accountId}
          onChange={account.pick}
        />
      </div>

      {accountError && <Notice tone="danger">{accountError}</Notice>}

      <Field label="Reference" error={errors.reference?.message}>
        <Input autoComplete="off" {...register('reference')} />
      </Field>

      <Field label="Notes" error={errors.notes?.message}>
        <Textarea rows={2} {...register('notes')} />
      </Field>
    </form>
  );
}
