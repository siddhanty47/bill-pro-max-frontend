/**
 * Security deposit form: record received, refund, adjust against dues, or edit an entry.
 * Rendered inside a `FormDialog` (it takes `formId` and renders no actions). Refund / adjust
 * (and editing one of those) can't exceed what is held on the site; the backend checks too.
 */
import { useEffect, useMemo, useRef } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button, Field, FormErrorSummary, Input, Notice, Select, Textarea } from '../ui';
import { FORM_MODE, focusFirstError } from './formUx';
import { formatMoney } from '../../utils/format';
import { todayIso } from '../../reports/params';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import { AccountSelect } from '../accounts/AccountSelect';
import { useAccountChoice } from '../accounts/useAccountChoice';
import styles from './DepositForm.module.css';
import type { DepositKind, Payment } from '../../types';
import { FormDateInput } from './FormDateInput';

type Method = Payment['method'];

export interface DepositFormValues {
  /** '' = the default site (party address) */
  siteCode: string;
  amount: number;
  date: string;
  method?: Method;
  reference?: string;
  notes?: string;
  /** Received/refunded: the account of its transaction (only when accounts can be read) */
  accountId?: string;
}

export interface DepositSiteOption {
  /** '' = the default site */
  code: string;
  label: string;
}

interface DepositFormProps {
  formId: string;
  /** received / refunded / adjusted = new entry of that kind; edit = change an entry */
  mode: DepositKind | 'edit';
  /** The kind of the entry being edited (mode 'edit') */
  kind?: DepositKind;
  sites: DepositSiteOption[];
  /** Held on the site: caps a refund / adjustment (edit adds the entry's own amount back) */
  held?: number;
  /** Adjust: what the party owes on the site */
  dues?: number;
  /** New entry: start on this site and lock it */
  initialSite?: string;
  /** Edit: the entry's values (site locked) */
  initial?: Partial<DepositFormValues>;
  onSubmit: (values: DepositFormValues) => Promise<void>;
  onDirtyChange?: (dirty: boolean) => void;
}

const LABELS: Record<string, string> = { amount: 'Amount', date: 'Date' };

export function DepositForm({
  formId,
  mode,
  kind,
  sites,
  held,
  dues,
  initialSite,
  initial,
  onSubmit,
  onDirtyChange,
}: DepositFormProps) {
  const entryKind: DepositKind = mode === 'edit' ? (kind ?? 'received') : mode;
  const givesBack = entryKind !== 'received';
  const needsMethod = entryKind !== 'adjusted';
  const max =
    givesBack && held !== undefined
      ? Math.round((held + (mode === 'edit' ? (initial?.amount ?? 0) : 0)) * 100) / 100
      : undefined;

  const schema = useMemo(
    () =>
      z.object({
        siteCode: z.string(),
        amount: z
          .number({ error: 'Enter an amount' })
          .min(0.01, 'Amount must be positive')
          .refine(v => max === undefined || v <= max, {
            message: `Only ${formatMoney(max ?? 0)} held for this site`,
          }),
        date: z.string().min(1, 'Date is required'),
        method: z.enum(['cash', 'bank_transfer', 'upi', 'cheque', 'other']).optional(),
        reference: z.string().max(100).optional(),
        notes: z.string().max(1000).optional(),
      }),
    [max]
  );

  const {
    register,
    control,
    handleSubmit,
    setValue,
    setFocus,
    formState: { errors, isDirty, submitCount },
  } = useForm<DepositFormValues>({
    ...FORM_MODE,
    resolver: zodResolver(schema),
    defaultValues: {
      siteCode: initial?.siteCode ?? initialSite ?? sites[0]?.code ?? '',
      amount: initial?.amount,
      date: initial?.date ?? todayIso(),
      method: needsMethod ? (initial?.method ?? 'cash') : undefined,
      reference: initial?.reference ?? '',
      notes: initial?.notes ?? '',
    },
  });

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  const amount = useWatch({ control, name: 'amount' });
  const method = useWatch({ control, name: 'method' });
  const { currentBusinessId } = useCurrentBusiness();
  const account = useAccountChoice(
    needsMethod ? currentBusinessId : null,
    method,
    initial?.accountId ?? undefined
  );
  const withAccount = needsMethod && account.available;
  const siteLocked = mode === 'edit' || initialSite !== undefined;

  // One submit at a time: a double tap on a phone must not send two requests
  const busy = useRef(false);
  const submit = async (values: DepositFormValues) => {
    if (busy.current) return;
    busy.current = true;
    try {
      const accountId = withAccount && account.accountId ? account.accountId : undefined;
      await onSubmit({
        ...values,
        method: needsMethod ? values.method : undefined,
        reference: values.reference || undefined,
        notes: values.notes || undefined,
        accountId,
      });
      if (accountId) account.remember(accountId);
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

      {entryKind === 'adjusted' && mode !== 'edit' && (
        <Notice tone="info">Lowers what the party owes on this site.</Notice>
      )}

      {givesBack && held !== undefined && mode !== 'edit' && (
        <p className={styles.facts}>
          <span>
            Held <span className="mono">{formatMoney(held)}</span>
          </span>
          {entryKind === 'adjusted' && dues !== undefined && (
            <span>
              Dues <span className="mono">{formatMoney(dues)}</span>
            </span>
          )}
        </p>
      )}

      <Field label="Site">
        <Select {...register('siteCode')} disabled={siteLocked}>
          {sites.map(s => (
            <option key={s.code} value={s.code}>
              {s.label}
            </option>
          ))}
        </Select>
      </Field>

      <div className={styles.pair}>
        <Field
          label="Amount (₹)"
          required
          error={errors.amount?.message}
          labelAction={
            entryKind === 'refunded' && mode !== 'edit' && held ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  setValue('amount', held, { shouldDirty: true, shouldValidate: true })
                }
              >
                Refund all
              </Button>
            ) : undefined
          }
        >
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

      {entryKind === 'adjusted' && dues !== undefined && amount > dues && (
        <Notice tone="warning">This leaves the party in credit.</Notice>
      )}

      {needsMethod && (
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
          <Field label="Reference" error={errors.reference?.message}>
            <Input autoComplete="off" {...register('reference')} />
          </Field>
        </div>
      )}

      {withAccount && (
        <AccountSelect
          accounts={account.accounts}
          value={account.accountId}
          onChange={account.pick}
        />
      )}

      <Field label="Notes" error={errors.notes?.message}>
        <Textarea rows={2} {...register('notes')} />
      </Field>
    </form>
  );
}
