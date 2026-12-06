import { describe, expect, it } from 'vitest';
import { quotationChip, quotationFileName } from './quotationLabels';

describe('quotationChip', () => {
  it('reads a converted quote as active and an open one as info', () => {
    expect(quotationChip('converted')).toEqual({ status: 'active' });
    expect(quotationChip('quotation')).toEqual({ status: 'quotation', tone: 'info' });
    expect(quotationChip('expired')).toEqual({ status: 'expired' });
    expect(quotationChip('declined')).toEqual({ status: 'declined' });
  });
});

describe('quotationFileName', () => {
  it('replaces characters outside [A-Za-z0-9._-] like the backend', () => {
    expect(quotationFileName('QT/2026-27/0004')).toBe('quotation-QT-2026-27-0004.pdf');
    expect(quotationFileName('QT 1#2')).toBe('quotation-QT-1-2.pdf');
  });
});
