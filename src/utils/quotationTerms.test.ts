import { describe, expect, it } from 'vitest';
import { addDaysIso, defaultQuotationTerms } from './quotationTerms';

describe('defaultQuotationTerms', () => {
  it('returns the six default lines with the due days filled in and no baked-in date', () => {
    expect(defaultQuotationTerms({ paymentDueDays: 15 }).split('\n')).toEqual([
      'This quotation is valid until the date shown above.',
      'Rates are per item per day; GST extra as applicable.',
      'Hire charges apply from the date of dispatch to the date of return.',
      'Bills are payable within 15 days of invoice.',
      'Damaged or short material is charged at the rates above.',
      'Cartage, loading and unloading as stated above.',
    ]);
  });
});

describe('addDaysIso', () => {
  it('adds calendar days across month and year ends', () => {
    expect(addDaysIso('2026-12-05', 30)).toBe('2027-01-04');
    expect(addDaysIso('2028-02-28', 1)).toBe('2028-02-29');
  });

  it('returns an empty string for an empty or invalid date', () => {
    expect(addDaysIso('', 30)).toBe('');
    expect(addDaysIso('nope', 30)).toBe('');
  });
});
