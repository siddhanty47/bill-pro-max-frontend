import { describe, expect, it } from 'vitest';
import { addDays, monthKeys, todayKey, weekDays, weekStart, weekdayOf } from './istDay';

describe('istDay', () => {
  it('today is the IST day', () => {
    expect(todayKey(new Date('2026-12-23T19:00:00Z'))).toBe('2026-12-24');
    expect(todayKey(new Date('2026-12-23T18:00:00Z'))).toBe('2026-12-23');
  });

  it('adds days across months', () => {
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('weeks start on Monday', () => {
    expect(weekdayOf('2026-12-27')).toBe(0);
    expect(weekStart('2026-12-27')).toBe('2026-12-21');
    expect(weekStart('2026-12-21')).toBe('2026-12-21');
    expect(weekDays('2026-12-24')).toEqual([
      '2026-12-21',
      '2026-12-22',
      '2026-12-23',
      '2026-12-24',
      '2026-12-25',
      '2026-12-26',
      '2026-12-27',
    ]);
  });

  it('lists every day of a month', () => {
    expect(monthKeys(2026, 2)).toHaveLength(28);
    expect(monthKeys(2028, 2)).toHaveLength(29);
    expect(monthKeys(2026, 12)[30]).toBe('2026-12-31');
  });
});
