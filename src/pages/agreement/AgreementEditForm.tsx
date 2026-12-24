/**
 * @fileoverview Edit an agreement in one form (agreement page "Edit")
 * @description Period, terms and each item's rate and opening stock. Fields a closed year
 * locks are read only (start → rates, site start → opening stock, effective end → end).
 * Submit hands the page only what changed: `agreement` (period + terms, one gated
 * agreement update) and `rates` (one gated rate update per changed row).
 */
import { useEffect } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { Agreement } from '../../types';
import { Field, Fieldset, FormErrorSummary, Input, Select } from '../../components/ui';
import { FORM_MODE, focusFirstError } from '../../components/forms/formUx';
import { MoreDetails } from '../../components/forms/MoreDetails';
import {
  day,
  diffAgreement,
  type AgreementEditChanges,
  type AgreementEditValues,
  type RateRow,
} from './agreementDiff';
import styles from './AgreementEditForm.module.css';
import { FormDateInput } from '../../components/forms/FormDateInput';

export type AgreementEditFormProps = {
  agreement: Agreement;
  rates: RateRow[];
  formId: string;
  onSubmit: (changes: AgreementEditChanges) => Promise<void>;
  onDirtyChange?: (dirty: boolean) => void;
  isSaving?: boolean;
  locks: { start: boolean; end: boolean; opening: boolean };
};

const money = z.union([z.literal(''), z.coerce.number().min(0, 'Enter 0 or more')]);
/** A required number: an emptied box is refused instead of coerced to 0. */
const filled = (message: string) =>
  z.union([z.string(), z.number()]).refine(v => String(v).trim() !== '', message);

const schema = z
  .object({
    startDate: z.string().min(1, 'Enter the start date'),
    endDate: z.string(),
    billingCycle: z.enum(['monthly', 'weekly', 'yearly']),
    paymentDueDays: filled('Enter a number').pipe(
      z.coerce
        .number<string | number>({ message: 'Enter a number' })
        .int('Whole days only')
        .min(0, 'Enter 0 or more')
    ),
    securityDeposit: money,
    deliveryCartage: money,
    returnCartage: money,
    loadingCharge: money,
    unloadingCharge: money,
    rates: z.array(
      z.object({
        itemId: z.string(),
        itemName: z.string(),
        ratePerDay: filled('Enter a rate').pipe(
          z.coerce.number<string | number>({ message: 'Enter a rate' }).min(0, 'Enter 0 or more')
        ),
        damageRate: money,
        shortRate: money,
        openingBalance: filled('Enter a number').pipe(
          z.coerce
            .number<string | number>({ message: 'Enter a number' })
            .int('Whole pieces only')
            .min(0, 'Enter 0 or more')
        ),
      })
    ),
  })
  .refine(v => !v.endDate || v.endDate >= v.startDate, {
    path: ['endDate'],
    message: 'End date is before the start date',
  });

type Values = z.input<typeof schema>;
type Parsed = z.output<typeof schema>;

const CHARGES = [
  ['securityDeposit', 'Security deposit'],
  ['deliveryCartage', 'Delivery cartage'],
  ['returnCartage', 'Return cartage'],
  ['loadingCharge', 'Loading charge'],
  ['unloadingCharge', 'Unloading charge'],
] as const;

const LABELS: Record<string, string> = {
  startDate: 'Start date',
  endDate: 'End date',
  paymentDueDays: 'Payment due days',
  rates: 'Items and rates',
  ...Object.fromEntries(CHARGES),
};

export function AgreementEditForm({
  agreement,
  rates,
  formId,
  onSubmit,
  onDirtyChange,
  isSaving,
  locks,
}: AgreementEditFormProps) {
  const t = agreement.terms;
  const {
    register,
    control,
    handleSubmit,
    setFocus,
    formState: { errors, isDirty, submitCount },
  } = useForm<Values, unknown, Parsed>({
    ...FORM_MODE,
    resolver: zodResolver(schema),
    defaultValues: {
      startDate: day(agreement.startDate),
      endDate: day(agreement.endDate),
      billingCycle: t.billingCycle,
      paymentDueDays: t.paymentDueDays,
      securityDeposit: t.securityDeposit ?? '',
      deliveryCartage: t.deliveryCartage ?? '',
      returnCartage: t.returnCartage ?? '',
      loadingCharge: t.loadingCharge ?? '',
      unloadingCharge: t.unloadingCharge ?? '',
      rates: rates.map(r => ({
        ...r,
        damageRate: r.damageRate ?? '',
        shortRate: r.shortRate ?? '',
      })),
    },
  });
  const { fields } = useFieldArray({ control, name: 'rates' });

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  return (
    <form
      id={formId}
      noValidate
      className={styles.form}
      onSubmit={handleSubmit(
        v => onSubmit(diffAgreement(agreement, rates, v as AgreementEditValues)),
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
        <Field
          label="Start date"
          required
          hint={locks.start ? 'Locked: the year is closed for this site.' : undefined}
          error={errors.startDate?.message}
        >
          <FormDateInput
            control={control}
            name="startDate"
            disabled={isSaving || locks.start}
            clearable
          />
        </Field>
        <Field
          label="End date"
          hint={locks.end ? 'Locked: the year is closed for this site.' : undefined}
          error={errors.endDate?.message}
        >
          <FormDateInput
            control={control}
            name="endDate"
            disabled={isSaving || locks.end}
            clearable
          />
        </Field>
      </div>

      <div className={styles.pair}>
        <Field label="Billing cycle">
          <Select {...register('billingCycle')} disabled={isSaving}>
            <option value="monthly">Monthly</option>
            <option value="weekly">Weekly</option>
            <option value="yearly">Yearly</option>
          </Select>
        </Field>
        <Field label="Payment due days" error={errors.paymentDueDays?.message}>
          <Input
            mono
            type="number"
            inputMode="numeric"
            {...register('paymentDueDays')}
            disabled={isSaving}
          />
        </Field>
      </div>

      {fields.length > 0 && (
        <Fieldset legend="Items and rates">
          <div className={styles.rates}>
            {fields.map((f, i) => (
              <div key={f.id} className={styles.rateRow}>
                <span className={styles.rateName}>{f.itemName}</span>
                <Field label="Rate per day (₹)" error={errors.rates?.[i]?.ratePerDay?.message}>
                  <Input
                    mono
                    type="number"
                    step="0.01"
                    inputMode="decimal"
                    aria-label={`${f.itemName} rate per day`}
                    {...register(`rates.${i}.ratePerDay`)}
                    disabled={isSaving || locks.start}
                  />
                </Field>
                <Field label="Damage rate (₹)" error={errors.rates?.[i]?.damageRate?.message}>
                  <Input
                    mono
                    type="number"
                    step="0.01"
                    inputMode="decimal"
                    aria-label={`${f.itemName} damage rate`}
                    {...register(`rates.${i}.damageRate`)}
                    disabled={isSaving || locks.start}
                  />
                </Field>
                <Field label="Short rate (₹)" error={errors.rates?.[i]?.shortRate?.message}>
                  <Input
                    mono
                    type="number"
                    step="0.01"
                    inputMode="decimal"
                    aria-label={`${f.itemName} short rate`}
                    {...register(`rates.${i}.shortRate`)}
                    disabled={isSaving || locks.start}
                  />
                </Field>
                <Field label="Opening stock" error={errors.rates?.[i]?.openingBalance?.message}>
                  <Input
                    mono
                    type="number"
                    inputMode="numeric"
                    aria-label={`${f.itemName} opening stock`}
                    {...register(`rates.${i}.openingBalance`)}
                    disabled={isSaving || locks.opening}
                  />
                </Field>
              </div>
            ))}
          </div>
        </Fieldset>
      )}

      <MoreDetails label="Charges">
        <div className={styles.charges}>
          {CHARGES.map(([key, label]) => (
            <Field key={key} label={`${label} (₹)`} error={errors[key]?.message}>
              <Input
                mono
                type="number"
                step="0.01"
                inputMode="decimal"
                {...register(key)}
                disabled={isSaving}
              />
            </Field>
          ))}
        </div>
      </MoreDetails>
    </form>
  );
}
