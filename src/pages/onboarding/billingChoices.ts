/** Billing settings of a business that is being added. */
import type { BusinessSettings } from '../../types';

const roundRate = (n: number) => Math.round(n * 100) / 100;

/** One GST rate as the four the settings keep: half state, half central, or all of it integrated */
export function taxRates(
  rate: number
): Pick<
  BusinessSettings,
  'defaultTaxRate' | 'defaultSgstRate' | 'defaultCgstRate' | 'defaultIgstRate'
> {
  const half = roundRate(rate / 2);
  return {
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
