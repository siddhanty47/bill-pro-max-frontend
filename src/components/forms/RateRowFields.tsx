/**
 * @fileoverview Rate cells of an agreement/quote item row
 * @description Table cells for rate per day, damage rate and short rate, each a number input
 * named `${namePrefix}.${index}.<field>`. Used inside a kit `Tr`. `onValueChange` lets a
 * parent remember edits (e.g. across category toggles). `hints` adds a muted line under a cell's
 * input (e.g. the item's own damage rate when the line has none).
 */
import type { FieldErrors, UseFormRegister } from 'react-hook-form';
import { Input, Td } from '../ui';
import styles from './RateRowFields.module.css';

export type RateField = 'ratePerDay' | 'damageRate' | 'shortRate';

export interface RateRowFieldsProps {
  index: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  register: UseFormRegister<any>;
  errors?: FieldErrors;
  /** Field array name, e.g. 'rates' */
  namePrefix: string;
  itemName?: string;
  disabled?: boolean;
  /** Omit to render only damage and short (the caller owns the rate cell) */
  showRate?: boolean;
  /** Accessible label prefix of the rate cell */
  rateLabel?: string;
  onValueChange?: (field: RateField, value: number) => void;
  /** Muted text under a cell's input, linked by aria-describedby */
  hints?: Partial<Record<RateField, string>>;
}

const LABELS: Record<RateField, string> = {
  ratePerDay: 'Rate per day',
  damageRate: 'Damage rate',
  shortRate: 'Short rate',
};

export function RateRowFields({
  index,
  register,
  errors,
  namePrefix,
  itemName = 'item',
  disabled,
  showRate = true,
  rateLabel = 'Rate per day',
  onValueChange,
  hints,
}: RateRowFieldsProps) {
  const fields: RateField[] = showRate
    ? ['ratePerDay', 'damageRate', 'shortRate']
    : ['damageRate', 'shortRate'];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rowErrors = (errors as any)?.[namePrefix]?.[index] as
    Partial<Record<RateField, unknown>> | undefined;
  return (
    <>
      {fields.map(field => {
        const hint = hints?.[field];
        const hintId = hint ? `${namePrefix}-${index}-${field}-hint` : undefined;
        return (
          <Td key={field} align="right">
            <Input
              aria-describedby={hintId}
              mono
              type="number"
              step="0.01"
              min="0"
              aria-label={`${field === 'ratePerDay' ? rateLabel : LABELS[field]} for ${itemName}`}
              className={styles.rateInput}
              invalid={Boolean(rowErrors?.[field])}
              {...register(`${namePrefix}.${index}.${field}`, {
                valueAsNumber: true,
                onChange: e => onValueChange?.(field, parseFloat(e.target.value) || 0),
              })}
              disabled={disabled}
            />
            {hint && (
              <span id={hintId} className={styles.hint}>
                {hint}
              </span>
            )}
          </Td>
        );
      })}
    </>
  );
}
