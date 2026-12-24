/**
 * Change rates form: closes an agreement the day before the new rates start and opens a
 * successor for the same site. Rates are prefilled with the current ones; only changed
 * rates are sent. On a site with a closed financial year the new rates must start after it.
 * A line with no damage/short rate of its own (legacy) keeps 0 in the input, is never sent
 * untouched, and shows the item's own rate (the one billing falls back to) as a hint.
 */
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { AgreementRateWithItem, ChangeAgreementRatesInput, Inventory } from '../../types';
import { Button, Field, Notice, Table, TBody, THead, Td, Th, Tr } from '../ui';
import { RateRowFields } from './RateRowFields';
import { formatDate, formatMoney } from '../../utils/format';
import { defaultLossRates } from '../../utils/lossRates';
import { isOnOrBeforeDay } from '../../utils/financialYear';
import type { SiteLock } from '../../hooks/useSiteLock';
import styles from './ChangeRatesForm.module.css';
import { FormDateInput } from './FormDateInput';

interface ChangeRatesFormProps {
  agreementId: string;
  /** ISO start date of the agreement being closed */
  startDate: string;
  rates: AgreementRateWithItem[];
  onSubmit: (input: ChangeAgreementRatesInput) => Promise<void>;
  onCancel: () => void;
  isLoading?: boolean;
  /** Server error to show (e.g. a bill already covers the date) */
  error?: string;
  /** The site's closed-year lock: the new rates cannot start on or before it */
  siteLock?: Pick<SiteLock, 'lockedThrough' | 'message'>;
  /** Inventory, for the item's own damage/short rate shown on lines that have none */
  inventory?: Pick<Inventory, '_id' | 'damageRate' | 'costPrice'>[];
}

/** "Item default ₹40" for a loss rate the line does not set itself */
function lossHints(
  r: AgreementRateWithItem,
  item: Pick<Inventory, 'damageRate' | 'costPrice'> | undefined
): Partial<Record<'damageRate' | 'shortRate', string>> | undefined {
  if (!item) return undefined;
  const loss = defaultLossRates(item);
  const hint = (v: number) => `Item default ${formatMoney(v)}`;
  return {
    ...(r.damageRate === undefined && { damageRate: hint(loss.damageRate) }),
    ...(r.shortRate === undefined && { shortRate: hint(loss.shortRate) }),
  };
}

/** "2026-09-01" -> "2026-08-31" (calendar days, no time zone) */
function dayBefore(day: string): string {
  const d = new Date(`${day}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

export function ChangeRatesForm({
  agreementId,
  startDate,
  rates,
  onSubmit,
  onCancel,
  isLoading,
  error,
  siteLock,
  inventory,
}: ChangeRatesFormProps) {
  const start = startDate.slice(0, 10);
  const lockedThrough = siteLock?.lockedThrough;
  const schema = z.object({
    effectiveDate: z
      .string()
      .min(1, 'Pick the date the new rates start')
      .refine(v => v > start, 'Pick a date after the agreement start')
      .refine(v => !lockedThrough || !isOnOrBeforeDay(v, lockedThrough), siteLock?.message ?? ''),
    rates: z.array(
      z.object({
        ratePerDay: z.number({ message: 'Enter a rate' }).min(0),
        damageRate: z.number({ message: 'Enter a rate' }).min(0),
        shortRate: z.number({ message: 'Enter a rate' }).min(0),
      })
    ),
  });
  type FormData = z.infer<typeof schema>;

  const {
    control,
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      effectiveDate: '',
      rates: rates.map(r => ({
        ratePerDay: r.ratePerDay,
        damageRate: r.damageRate ?? 0,
        shortRate: r.shortRate ?? 0,
      })),
    },
  });
  const effectiveDate = useWatch({ control, name: 'effectiveDate' });
  const showSummary = /^\d{4}-\d{2}-\d{2}$/.test(effectiveDate ?? '') && effectiveDate > start;

  const submit = (data: FormData) =>
    onSubmit({
      effectiveDate: data.effectiveDate,
      rates: rates.flatMap((r, i) => {
        const next = data.rates[i];
        const changed =
          next.ratePerDay !== r.ratePerDay ||
          next.damageRate !== (r.damageRate ?? 0) ||
          next.shortRate !== (r.shortRate ?? 0);
        if (!changed) return [];
        // Damage/short go along when set on the line or edited; an untouched absent one stays absent.
        const line: ChangeAgreementRatesInput['rates'][number] = {
          itemId: r.itemId,
          ratePerDay: next.ratePerDay,
        };
        if (r.damageRate !== undefined || next.damageRate !== 0) line.damageRate = next.damageRate;
        if (r.shortRate !== undefined || next.shortRate !== 0) line.shortRate = next.shortRate;
        return [line];
      }),
    });

  return (
    <form className={styles.form} onSubmit={handleSubmit(submit)} noValidate>
      {error && <Notice tone="danger">{error}</Notice>}

      <Field label="New rates from" required error={errors.effectiveDate?.message}>
        <FormDateInput control={control} name="effectiveDate" disabled={isLoading} clearable />
      </Field>

      {showSummary && (
        <p className={styles.summary}>
          {`Closes ${agreementId} on ${formatDate(dayBefore(effectiveDate))}, new agreement from ${formatDate(effectiveDate)}`}
        </p>
      )}

      <Table aria-label="New rates">
        <THead>
          <Tr>
            <Th>Item</Th>
            <Th align="right">Current rate</Th>
            <Th align="right">New rate</Th>
            <Th align="right">Damage rate</Th>
            <Th align="right">Short rate</Th>
          </Tr>
        </THead>
        <TBody>
          {rates.map((r, i) => (
            <Tr key={r.itemId}>
              <Td>{r.itemName}</Td>
              <Td align="right" mono>
                {formatMoney(r.ratePerDay)}
              </Td>
              <RateRowFields
                index={i}
                register={register}
                errors={errors}
                namePrefix="rates"
                itemName={r.itemName}
                rateLabel="New rate"
                disabled={isLoading}
                hints={lossHints(
                  r,
                  inventory?.find(i => i._id === r.itemId)
                )}
              />
            </Tr>
          ))}
        </TBody>
      </Table>

      <div className={styles.actions}>
        <Button onClick={onCancel} disabled={isLoading}>
          Cancel
        </Button>
        <Button variant="primary" type="submit" loading={isLoading}>
          Change rates
        </Button>
      </div>
    </form>
  );
}
