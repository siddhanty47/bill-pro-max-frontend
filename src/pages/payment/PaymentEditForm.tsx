/**
 * @fileoverview Edit a payment in one form (payment page "Edit")
 * @description Amount, date, method, reference, notes, and the site of an on-account payment.
 * Party, bill and type stay. Submit hands the page only what changed (PATCH /payments/:id).
 */
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { Payment, Site, UpdatePaymentInput } from '../../types';
import { Field, FormErrorSummary, Input, Select, Textarea } from '../../components/ui';
import { FORM_MODE, focusFirstError } from '../../components/forms/formUx';
import { DEFAULT_SITE_LABEL } from '../../utils/sites';
import { day, diffPayment, type PaymentEditValues } from './paymentDiff';
import { AccountSelect } from '../../components/accounts/AccountSelect';
import { useAccountChoice } from '../../components/accounts/useAccountChoice';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import styles from './PaymentEditForm.module.css';
import { FormDateInput } from '../../components/forms/FormDateInput';

export type PaymentEditFormProps = {
  payment: Payment;
  /** The party's sites; the site field shows only for on-account payments */
  sites: Site[];
  formId: string;
  onSubmit: (data: UpdatePaymentInput) => Promise<void>;
  onDirtyChange?: (dirty: boolean) => void;
  isSaving?: boolean;
  /** Most the amount may be (the bill's balance plus this payment); bill payments only */
  maxAmount?: number;
};

const METHODS = [
  ['bank_transfer', 'Bank transfer'],
  ['cash', 'Cash'],
  ['upi', 'UPI'],
  ['cheque', 'Cheque'],
  ['other', 'Other'],
] as const;

const LABELS: Record<string, string> = {
  amount: 'Amount',
  date: 'Date',
  reference: 'Reference',
  notes: 'Notes',
};

function makeSchema(maxAmount?: number) {
  const amount = z.coerce
    .number({ message: 'Enter an amount' })
    .min(0.01, 'Amount must be positive');
  return z.object({
    amount:
      maxAmount === undefined
        ? amount
        : amount.max(maxAmount, `The bill only has ₹${maxAmount} left to pay`),
    method: z.enum(['cash', 'bank_transfer', 'upi', 'cheque', 'other']),
    reference: z.string().max(100, 'Keep it under 100 characters'),
    date: z.string().min(1, 'Enter the date'),
    notes: z.string().max(1000, 'Keep it under 1000 characters'),
    siteCode: z.string(),
  });
}

type Values = z.input<ReturnType<typeof makeSchema>>;

export function PaymentEditForm({
  payment,
  sites,
  formId,
  onSubmit,
  onDirtyChange,
  isSaving,
  maxAmount,
}: PaymentEditFormProps) {
  const { currentBusinessId } = useCurrentBusiness();
  // A deposit adjustment moves no cash: it has no account to change
  const hasAccount = payment.kind !== 'deposit_adjusted' && !payment.depositId;
  const account = useAccountChoice(
    hasAccount ? currentBusinessId : null,
    payment.method,
    // No account yet (saved before accounts): stays unset until the user picks one
    payment.accountId ?? ''
  );
  const accountChange =
    account.available && account.accountId && account.accountId !== payment.accountId
      ? { accountId: account.accountId }
      : {};
  const {
    register,
    control,
    handleSubmit,
    setFocus,
    formState: { errors, isDirty, submitCount },
  } = useForm<Values, unknown, PaymentEditValues>({
    ...FORM_MODE,
    resolver: zodResolver(makeSchema(maxAmount)),
    defaultValues: {
      amount: payment.amount,
      method: payment.method,
      reference: payment.reference ?? '',
      date: day(payment.date),
      notes: payment.notes ?? '',
      siteCode: payment.siteCode ?? '',
    },
  });

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  return (
    <form
      id={formId}
      noValidate
      className={styles.form}
      onSubmit={handleSubmit(
        v => onSubmit({ ...diffPayment(payment, v), ...accountChange }),
        e => focusFirstError(e, setFocus)
      )}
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
            {...register('amount')}
            disabled={isSaving}
          />
        </Field>
        <Field label="Date" required error={errors.date?.message}>
          <FormDateInput control={control} name="date" disabled={isSaving} clearable />
        </Field>
      </div>
      <div className={styles.pair}>
        <Field label="Method">
          <Select {...register('method')} disabled={isSaving}>
            {METHODS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Reference" error={errors.reference?.message}>
          <Input mono {...register('reference')} disabled={isSaving} />
        </Field>
      </div>
      {account.available && (
        <AccountSelect
          accounts={account.accounts}
          value={account.accountId}
          onChange={account.pick}
          disabled={isSaving}
        />
      )}
      {!payment.billId && sites.length > 0 && (
        <Field label="Site">
          <Select {...register('siteCode')} disabled={isSaving}>
            <option value="">{DEFAULT_SITE_LABEL}</option>
            {sites.map(s => (
              <option key={s.code} value={s.code}>
                {s.code} — {s.address}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <Field label="Notes" error={errors.notes?.message}>
        <Textarea rows={3} {...register('notes')} disabled={isSaving} />
      </Field>
    </form>
  );
}
