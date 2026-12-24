import { describe, expect, it } from 'vitest';
import { rangeLabel, askedLabel } from './requestText';

describe('rangeLabel', () => {
  it('reads a day, a range in one month and a range across months', () => {
    expect(rangeLabel('2026-12-26', '2026-12-26')).toBe('26 Dec');
    expect(rangeLabel('2026-12-26', '2026-12-28')).toBe('26–28 Dec');
    expect(rangeLabel('2026-12-30', '2027-01-02')).toBe('30 Dec – 2 Jan');
  });
});

describe('askedLabel', () => {
  it('names what was asked', () => {
    expect(askedLabel('leave')).toBe('Leave');
    expect(askedLabel('half-day')).toBe('Half day');
    expect(askedLabel('present')).toBe('Present');
  });
});
