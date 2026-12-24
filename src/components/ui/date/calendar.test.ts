import { describe, expect, it } from 'vitest';
import {
  addMonths,
  formatDay,
  formatLongDay,
  formatMonthLabel,
  inRange,
  monthGrid,
  parseTyped,
} from './calendar';

const t = '2026-12-24';

describe('parseTyped', () => {
  it.each([
    ['2412', '2026-12-24'],
    ['3112', '2026-12-31'],
    ['24/12/26', '2026-12-24'],
    ['1-1-2027', '2027-01-01'],
    ['1.1', '2026-01-01'],
    ['5 3 2025', '2025-03-05'],
    ['241226', '2026-12-24'],
    ['24122026', '2026-12-24'],
    [' 04/12/2026 ', '2026-12-04'],
    ['2026-12-01', '2026-12-01'],
    ['2026-2-3', '2026-02-03'],
  ])('%s → %s', (text, iso) => {
    expect(parseTyped(text, t)).toBe(iso);
  });

  it.each([
    '29/02/2027',
    '31/04/2026',
    '00/12/2026',
    '12/13/2026',
    'abc',
    '',
    '123',
    '1/2/3/4',
    '1/2/123',
    '31/12/0226',
    '01011899',
  ])('%s is not a day', text => {
    expect(parseTyped(text, t)).toBeNull();
  });

  it('accepts 29 February in a leap year', () => {
    expect(parseTyped('29/02/2028', t)).toBe('2028-02-29');
  });
});

describe('calendar helpers', () => {
  it('formats a day key as DD/MM/YYYY', () => {
    expect(formatDay('2026-12-04')).toBe('04/12/2026');
    expect(formatDay('')).toBe('');
    // Anything that isn't a day key (e.g. a scan that sent DD/MM/YYYY) shows empty, not garbage.
    expect(formatDay('30/10/2026')).toBe('');
    expect(formatDay('2026-12-04T00:00:00.000Z')).toBe('04/12/2026');
  });

  it('long labels', () => {
    expect(formatLongDay('2026-12-17')).toBe('17 December 2026');
    expect(formatMonthLabel('2026-12')).toBe('December 2026');
  });

  it('month grid is 42 days from the Monday on or before the 1st', () => {
    const grid = monthGrid('2026-12');
    expect(grid).toHaveLength(42);
    expect(grid[0]).toBe('2026-11-30');
    expect(grid[1]).toBe('2026-12-01');
    expect(monthGrid('2026-06')[0]).toBe('2026-06-01');
  });

  it('adds months across years', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
    expect(addMonths('2026-05', -17)).toBe('2024-12');
  });

  it('range checks', () => {
    expect(inRange('2026-12-25', undefined, '2026-12-24')).toBe(false);
    expect(inRange('2026-12-24', '2026-12-24', '2026-12-24')).toBe(true);
    expect(inRange('2026-11-30', '2026-12-01')).toBe(false);
    expect(inRange('2026-11-30')).toBe(true);
  });
});
