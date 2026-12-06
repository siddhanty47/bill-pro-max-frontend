import type { AssistantValue, AssistantValueKind } from '../../../types';

type Raw = AssistantValue['value'] | undefined;

/** A display value with nothing to show: null, missing, or blank text. */
export function isEmptyValue(raw: Raw): boolean {
  return raw === null || raw === undefined || (typeof raw === 'string' && raw.trim() === '');
}

/** The number behind a numeric value, or null (blank and non-numeric strings included). */
export function toNumber(raw: Raw): number | null {
  if (raw === null || raw === undefined || isEmptyValue(raw)) return null;
  const n = typeof raw === 'number' ? raw : Number(raw.trim());
  return Number.isFinite(n) ? n : null;
}

/** Amounts and quantities sit right-aligned unless the column says otherwise. */
export function alignOf(column: { kind: AssistantValueKind; align?: 'end' }): 'left' | 'right' {
  return column.align === 'end' || column.kind === 'money' || column.kind === 'qty'
    ? 'right'
    : 'left';
}
