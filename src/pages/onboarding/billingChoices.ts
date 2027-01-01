/** Billing answers of the setup screens ↔ business settings. */
import type { Business, BusinessSettings } from '../../types';

export type GstChoice = '18' | 'other' | 'none';
export type BillingChoices = {
  gst: GstChoice;
  /** Used with `other` */
  rate: number;
  cycle: BusinessSettings['billingCycle'];
  dueDays: number;
};

const roundRate = (n: number) => Math.round(n * 100) / 100;

export function readChoices(business: Business): BillingChoices {
  const s = business.settings;
  const rate = s?.defaultIgstRate ?? s?.defaultTaxRate ?? 18;
  // Without a GST number a business cannot charge GST, so that is the better first guess
  const untouched = rate === 18 && !business.gst;
  return {
    gst: untouched || rate === 0 ? 'none' : rate === 18 ? '18' : 'other',
    rate,
    cycle: s?.billingCycle ?? 'monthly',
    dueDays: s?.defaultPaymentDueDays ?? 15,
  };
}

export const gstRate = (c: BillingChoices): number =>
  c.gst === '18' ? 18 : c.gst === 'none' ? 0 : c.rate;

export function toSettings(c: BillingChoices): Partial<BusinessSettings> {
  const rate = gstRate(c);
  const half = roundRate(rate / 2);
  return {
    billingCycle: c.cycle,
    defaultPaymentDueDays: c.dueDays,
    defaultTaxRate: rate,
    defaultSgstRate: half,
    defaultCgstRate: roundRate(rate - half),
    defaultIgstRate: rate,
  };
}

/** What a second business takes over from the one that is open: how it bills, nothing printed */
export function copiedSettings(s: BusinessSettings): Partial<BusinessSettings> {
  return {
    billingCycle: s.billingCycle,
    currency: s.currency,
    defaultPaymentDueDays: s.defaultPaymentDueDays,
    defaultTaxRate: s.defaultTaxRate,
    defaultSgstRate: s.defaultSgstRate,
    defaultCgstRate: s.defaultCgstRate,
    defaultIgstRate: s.defaultIgstRate,
  };
}

const EVERY = { monthly: 'every month', weekly: 'every week', yearly: 'every year' } as const;

/** "GST 18%, bills every month, customers pay within 15 days" */
export function billingSummary(c: BillingChoices): string {
  const rate = gstRate(c);
  const gst = rate > 0 ? `GST ${rate}%` : 'No GST';
  return `${gst}, bills ${EVERY[c.cycle]}, customers pay within ${c.dueDays} days`;
}
