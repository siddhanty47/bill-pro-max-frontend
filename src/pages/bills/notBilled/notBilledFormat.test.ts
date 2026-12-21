import { describe, expect, it } from 'vitest';
import {
  dayRangeLabel,
  lastIstMonth,
  monthEnd,
  monthLabel,
  monthOptions,
  whyLabel,
} from './notBilledFormat';

describe('notBilledFormat', () => {
  it('lastIstMonth is the month before the IST month', () => {
    expect(lastIstMonth(new Date('2026-12-01T00:10:00+05:30'))).toBe('2026-11');
    expect(lastIstMonth(new Date('2026-11-30T23:50:00+05:30'))).toBe('2026-10');
    expect(lastIstMonth(new Date('2027-01-05T10:00:00+05:30'))).toBe('2026-12');
  });

  it('monthOptions start at last month, newest first, no current month', () => {
    const opts = monthOptions(new Date('2026-12-21T10:00:00+05:30'), 3);
    expect(opts).toEqual([
      { value: '2026-11', label: 'November 2026' },
      { value: '2026-10', label: 'October 2026' },
      { value: '2026-09', label: 'September 2026' },
    ]);
  });

  it('labels months, month ends and day ranges', () => {
    expect(monthLabel('2026-11')).toBe('November 2026');
    expect(monthEnd('2026-11')).toBe('2026-11-30');
    expect(monthEnd('2028-02')).toBe('2028-02-29');
    expect(dayRangeLabel({ from: '2026-11-01', to: '2026-11-30' })).toBe('1–30 Nov');
    expect(dayRangeLabel({ from: '2026-11-16', to: '2026-11-16' })).toBe('16 Nov');
  });

  it('labels why', () => {
    expect(whyLabel('no-bill')).toBe('No bill');
    expect(whyLabel('part-billed')).toBe('Part-billed');
    expect(whyLabel('failed')).toBe('Could not price');
  });
});
