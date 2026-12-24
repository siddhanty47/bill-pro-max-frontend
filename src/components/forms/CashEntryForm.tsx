/**
 * Entry with no party: an expense, other income, owner money or a transfer between accounts.
 * Rendered inside a `FormDialog` (it takes `formId` and renders no actions). New entries send a
 * `CashEntryInput`; edits send the editable fields only (kind and direction never change).
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Field, FormErrorSummary, Input, Notice, SegmentedControl, Select, Textarea } from '../ui';
import { FORM_MODE, focusFirstError } from './formUx';
import { todayIso } from '../../reports/params';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import { useGetAccountsQuery } from '../../api/accountApi';
import { AccountSelect } from '../accounts/AccountSelect';
import { useAccountChoice } from '../accounts/useAccountChoice';
import { categoriesOf } from '../../utils/categories';
import type { EntryKind } from '../../utils/transactionKind';
import type { CashEntryInput, Payment, UpdateCashEntryInput } from '../../types';
import styles from './CashEntryForm.module.css';
import { FormDateInput } from './FormDateInput';

type Method = Payment['method'];

interface Values {
  category: string;
  payee: string;
  direction: 'in' | 'out';
  amount: number;
  date: string;
  method: Method;
  fromAccountId: string;
  toAccountId: string;
  reference: string;
  notes: string;
}

interface CashEntryFormProps {
  formId: string;
  kind: EntryKind;
  /** Edit: the entry being changed */
  initial?: Payment;
  onSubmit: (input: CashEntryInput | UpdateCashEntryInput) => Promise<void>;
  onDirtyChange?: (dirty: boolean) => void;
}

const LABELS: Record<string, string> = {
  category: 'Category',
  amount: 'Amount',
  date: 'Date',
  toAccountId: 'To account',
};
const SAME_ACCOUNTS = 'Pick two different accounts';

export function CashEntryForm({
  formId,
  kind,
  initial,
  onSubmit,
  onDirtyChange,
}: CashEntryFormProps) {
  const hasCategory = kind === 'expense' || kind === 'other_income';
  const isTransfer = kind === 'transfer';
  const { currentBusinessId, currentBusiness } = useCurrentBusiness();

  const categories = useMemo(() => {
    if (!hasCategory) return [];
    const list = categoriesOf(currentBusiness?.settings, kind);
    // An old entry keeps a category that has since left the list
    return initial?.category && !list.includes(initial.category)
      ? [initial.category, ...list]
      : list;
  }, [hasCategory, currentBusiness?.settings, kind, initial?.category]);

  const schema = useMemo(
    () =>
      z
        .object({
          category: hasCategory ? z.string().min(1, 'Pick a category') : z.string(),
          payee: z.string().max(100),
          direction: z.enum(['in', 'out']),
          amount: z.number({ error: 'Enter an amount' }).min(0.01, 'Amount must be positive'),
          date: z.string().min(1, 'Date is required'),
          method: z.enum(['cash', 'bank_transfer', 'upi', 'cheque', 'other']),
          fromAccountId: z.string(),
          toAccountId: z.string(),
          reference: z.string().max(100),
          notes: z.string().max(1000),
        })
        .refine(v => !isTransfer || v.fromAccountId !== v.toAccountId, {
          path: ['toAccountId'],
          message: SAME_ACCOUNTS,
        }),
    [hasCategory, isTransfer]
  );

  const {
    register,
    control,
    handleSubmit,
    setValue,
    getValues,
    setFocus,
    formState: { errors, isDirty, submitCount },
  } = useForm<Values>({
    ...FORM_MODE,
    resolver: zodResolver(schema),
    defaultValues: {
      category: initial?.category ?? '',
      payee: initial?.payee ?? '',
      direction: initial?.type === 'payable' ? 'out' : 'in',
      amount: initial?.amount,
      date: initial?.date ? initial.date.slice(0, 10) : todayIso(),
      method: initial?.method ?? (isTransfer ? 'bank_transfer' : 'cash'),
      fromAccountId: initial?.accountId ?? '',
      toAccountId: initial?.toAccountId ?? '',
      reference: initial?.reference ?? '',
      notes: initial?.notes ?? '',
    },
  });

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  const method = useWatch({ control, name: 'method' });
  const account = useAccountChoice(
    isTransfer ? null : currentBusinessId,
    method,
    initial?.accountId
  );
  const [accountError, setAccountError] = useState<string | undefined>();

  // A transfer starts from the default cash account into the default bank account
  const { data: allAccounts } = useGetAccountsQuery(
    { businessId: currentBusinessId ?? '', includeArchived: !!initial },
    { skip: !isTransfer || !currentBusinessId }
  );
  const transferAccounts = useMemo(
    () =>
      (allAccounts ?? []).filter(
        a => a.isActive || a._id === initial?.accountId || a._id === initial?.toAccountId
      ),
    [allAccounts, initial?.accountId, initial?.toAccountId]
  );
  useEffect(() => {
    if (!isTransfer || initial || transferAccounts.length === 0) return;
    const byKind = (k: 'cash' | 'bank') =>
      transferAccounts.find(a => a.isDefault && a.isActive && a.kind === k)?._id ?? '';
    if (!getValues('fromAccountId')) setValue('fromAccountId', byKind('cash'));
    if (!getValues('toAccountId')) setValue('toAccountId', byKind('bank'));
  }, [isTransfer, initial, transferAccounts, getValues, setValue]);

  // One submit at a time: a double tap on a phone must not send two requests
  const busy = useRef(false);
  const submit = async (v: Values) => {
    if (busy.current) return;
    const accountId = isTransfer ? v.fromAccountId : account.accountId;
    if (!accountId) {
      setAccountError('Choose an account');
      return;
    }
    setAccountError(undefined);
    busy.current = true;
    try {
      // A new entry leaves an empty field out; an edit sends '' so a cleared field is cleared
      const text = (value: string) => value.trim() || (initial ? '' : undefined);
      const common = {
        amount: v.amount,
        date: v.date,
        method: v.method,
        accountId,
        reference: text(v.reference),
        notes: text(v.notes),
      };
      const extra = hasCategory
        ? { category: v.category, payee: text(v.payee) }
        : isTransfer
          ? { toAccountId: v.toAccountId }
          : {};
      if (initial) {
        await onSubmit({ ...common, ...extra } as UpdateCashEntryInput);
      } else if (kind === 'owner_money') {
        await onSubmit({ ...common, kind, direction: v.direction });
      } else {
        await onSubmit({ ...common, ...extra, kind } as CashEntryInput);
      }
      if (!isTransfer) account.remember(accountId);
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

      {kind === 'owner_money' && !initial && (
        <Controller
          control={control}
          name="direction"
          render={({ field }) => (
            <SegmentedControl
              label="Direction"
              value={field.value}
              onChange={field.onChange}
              options={[
                { value: 'in', label: 'Money in' },
                { value: 'out', label: 'Money out' },
              ]}
            />
          )}
        />
      )}

      {hasCategory && (
        <Field label="Category" required error={errors.category?.message}>
          <Select {...register('category')}>
            {!initial && <option value="">Choose category</option>}
            {categories.map(c => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
        </Field>
      )}

      {isTransfer && (
        <div className={styles.pair}>
          <Field label="From account">
            <Select {...register('fromAccountId')}>
              {transferAccounts.map(a => (
                <option key={a._id} value={a._id}>
                  {a.isActive ? a.name : `${a.name} (archived)`}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="To account" error={errors.toAccountId?.message}>
            <Select {...register('toAccountId')}>
              {transferAccounts.map(a => (
                <option key={a._id} value={a._id}>
                  {a.isActive ? a.name : `${a.name} (archived)`}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      )}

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

      {!isTransfer && (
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
      )}

      {accountError && <Notice tone="danger">{accountError}</Notice>}

      {hasCategory && (
        <Field label="Payee" error={errors.payee?.message}>
          <Input autoComplete="off" {...register('payee')} />
        </Field>
      )}

      <Field label="Reference" error={errors.reference?.message}>
        <Input autoComplete="off" {...register('reference')} />
      </Field>

      <Field label="Notes" error={errors.notes?.message}>
        <Textarea rows={2} {...register('notes')} />
      </Field>
    </form>
  );
}
