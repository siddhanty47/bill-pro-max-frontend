import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Field, FormErrorSummary, Input } from '../ui';
import { FORM_MODE, focusFirstError } from '../forms/formUx';
import type { Account, CreateAccountInput } from '../../types';
import { todayIso } from '../../reports/params';
import { FormChoice } from '../forms/FormChoice';
import styles from './AccountForm.module.css';
import { FormDateInput } from '../forms/FormDateInput';

const schema = z.object({
  name: z.string().trim().min(1, 'Enter a name').max(60),
  kind: z.enum(['cash', 'bank']),
  openingBalance: z.number({ error: 'Enter an amount (0 if none)' }),
  openingDate: z.string().min(1, 'Pick a date'),
});

const LABELS = {
  name: 'Name',
  kind: 'Kind',
  openingBalance: 'Opening balance',
  openingDate: 'Opening date',
};

interface AccountFormProps {
  formId: string;
  /** Editing this account (its kind stays) */
  account?: Account;
  onSubmit: (data: CreateAccountInput) => Promise<void>;
  onDirtyChange?: (dirty: boolean) => void;
  isSaving?: boolean;
}

/** Name, kind and opening balance of a cash or bank account */
const KINDS = [
  { value: 'bank', label: 'Bank' },
  { value: 'cash', label: 'Cash' },
];

export function AccountForm({
  formId,
  account,
  onSubmit,
  onDirtyChange,
  isSaving,
}: AccountFormProps) {
  const {
    register,
    control,
    handleSubmit,
    setFocus,
    formState: { errors, isDirty, submitCount },
  } = useForm<z.infer<typeof schema>>({
    ...FORM_MODE,
    resolver: zodResolver(schema),
    defaultValues: {
      name: account?.name ?? '',
      kind: account?.kind ?? 'bank',
      openingBalance: account?.openingBalance ?? 0,
      openingDate: account ? account.openingDate.slice(0, 10) : todayIso(),
    },
  });

  useEffect(() => onDirtyChange?.(isDirty), [isDirty, onDirtyChange]);

  return (
    <form
      id={formId}
      noValidate
      className={styles.form}
      onSubmit={handleSubmit(onSubmit, e => focusFirstError(e, setFocus))}
    >
      <FormErrorSummary
        errors={errors}
        labels={LABELS}
        show={submitCount > 0}
        setFocus={setFocus}
      />
      <Field label="Name" required error={errors.name?.message}>
        <Input autoComplete="off" {...register('name')} disabled={isSaving} />
      </Field>
      <Field label="Kind" required>
        <FormChoice
          control={control}
          name="kind"
          options={KINDS}
          disabled={isSaving || !!account}
        />
      </Field>
      <div className={styles.pair}>
        <Field label="Opening balance" required error={errors.openingBalance?.message}>
          <Input
            money
            {...register('openingBalance', { valueAsNumber: true })}
            disabled={isSaving}
          />
        </Field>
        <Field label="Opening date" required error={errors.openingDate?.message}>
          <FormDateInput control={control} name="openingDate" disabled={isSaving} clearable />
        </Field>
      </div>
    </form>
  );
}
