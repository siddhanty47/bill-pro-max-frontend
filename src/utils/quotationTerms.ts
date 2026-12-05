/**
 * @fileoverview Quotation date and terms helpers
 * @description `defaultQuotationTerms` is the built-in T&C a new quote starts with when the
 * business has no `settings.quotationTerms` (spec §6), placeholders resolved to plain text.
 * `addDaysIso` moves a `YYYY-MM-DD` calendar day (the default validity is quote date + 30).
 */
import { FULL_DATE, formatDate } from './format';

/** Days a new quote stays valid by default */
export const QUOTE_VALID_DAYS = 30;

/** `YYYY-MM-DD` plus `days` calendar days; '' when the input is not a date */
export function addDaysIso(day: string, days: number): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return '';
  const d = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return '';
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** The six default T&C lines, `\n`-joined, with the validity date and payment days filled in */
export function defaultQuotationTerms({
  validUntil,
  paymentDueDays,
}: {
  validUntil: string;
  paymentDueDays: number;
}): string {
  const until = formatDate(validUntil, FULL_DATE) || 'the date above';
  return [
    `This quotation is valid until ${until}.`,
    'Rates are per item per day; GST extra as applicable.',
    'Hire charges apply from the date of dispatch to the date of return.',
    `Bills are payable within ${paymentDueDays} days of invoice.`,
    'Damaged or short material is charged at the rates above.',
    'Cartage, loading and unloading as stated above.',
  ].join('\n');
}
