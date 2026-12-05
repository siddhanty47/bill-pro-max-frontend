/**
 * What the agreement edit form changed, split into the agreement update (period + terms)
 * and one rate update per changed row.
 */
import type { Agreement, UpdateAgreementInput } from '../../types';

export type RateRow = {
  itemId: string;
  itemName: string;
  ratePerDay: number;
  openingBalance: number;
  /** Absent on a line saved before damage/short rates were stored */
  damageRate?: number;
  shortRate?: number;
};

type RateChange = {
  ratePerDay?: number;
  openingBalance?: number;
  damageRate?: number;
  shortRate?: number;
};

export type AgreementEditChanges = {
  agreement: UpdateAgreementInput;
  rates: Array<{ itemId: string; data: RateChange }>;
};

export const CHARGE_KEYS = [
  'securityDeposit',
  'deliveryCartage',
  'returnCartage',
  'loadingCharge',
  'unloadingCharge',
] as const;

/** The form's parsed values */
export type AgreementEditValues = {
  startDate: string;
  endDate: string;
  billingCycle: 'monthly' | 'weekly' | 'yearly';
  paymentDueDays: number;
  rates: Array<{
    itemId: string;
    ratePerDay: number;
    openingBalance: number;
    damageRate?: number | '';
    shortRate?: number | '';
  }>;
} & Record<(typeof CHARGE_KEYS)[number], number | ''>;

export const day = (d?: string | null): string =>
  d ? new Date(d).toISOString().split('T')[0] : '';

export function diffAgreement(
  agreement: Agreement,
  rates: RateRow[],
  v: AgreementEditValues
): AgreementEditChanges {
  const out: AgreementEditChanges = { agreement: {}, rates: [] };
  if (v.startDate !== day(agreement.startDate)) out.agreement.startDate = v.startDate;
  if (v.endDate !== day(agreement.endDate)) out.agreement.endDate = v.endDate || null;
  const terms: NonNullable<UpdateAgreementInput['terms']> = {};
  if (v.billingCycle !== agreement.terms.billingCycle) terms.billingCycle = v.billingCycle;
  if (v.paymentDueDays !== agreement.terms.paymentDueDays) terms.paymentDueDays = v.paymentDueDays;
  for (const key of CHARGE_KEYS) {
    const next = v[key] === '' ? undefined : (v[key] as number);
    if (next !== undefined && next !== agreement.terms[key]) terms[key] = next;
  }
  if (Object.keys(terms).length) out.agreement.terms = terms;
  for (const row of v.rates) {
    const before = rates.find(r => r.itemId === row.itemId);
    if (!before) continue;
    const data: RateChange = {};
    if (row.ratePerDay !== before.ratePerDay) data.ratePerDay = row.ratePerDay;
    if (row.openingBalance !== before.openingBalance) data.openingBalance = row.openingBalance;
    for (const key of ['damageRate', 'shortRate'] as const) {
      const next = row[key];
      if (typeof next === 'number' && next !== before[key]) data[key] = next;
    }
    if (Object.keys(data).length) out.rates.push({ itemId: row.itemId, data });
  }
  return out;
}
