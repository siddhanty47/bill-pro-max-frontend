import { describe, expect, it } from 'vitest';
import { addDaysIso, defaultQuotationTerms } from './quotationTerms';

describe('defaultQuotationTerms', () => {
  it('returns the six default lines with the date and due days filled in', () => {
    expect(
      defaultQuotationTerms({ validUntil: '2027-01-04', paymentDueDays: 15 }).split('\n')
    ).toEqual([
      'This quotation is valid until 4 Jan 2027.',
      'Rates are per item per day; GST extra as applicable.',
      'Hire charges apply from the date of dispatch to the date of return.',
      'Bills are payable within 15 days of invoice.',
      'Damaged or short material is charged at the rates above.',
      'Cartage, loading and unloading as stated above.',
    ]);
  });

  it('keeps the placeholder line readable when the date is missing', () => {
    expect(defaultQuotationTerms({ validUntil: '', paymentDueDays: 0 })).toContain(
      'This quotation is valid until the date above.'
    );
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
