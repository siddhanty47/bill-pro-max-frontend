/**
 * @file Not billed labels
 * @description IST months (YYYY-MM) and day ranges as the Not billed tab shows them.
 */

import type { DayRange, NotBilledWhy } from '../../../types';

const IST_MS = 330 * 60 * 1000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** `month` moved by `n` months */
function shift(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number);
  const i = y * 12 + (m - 1) + n;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
}

/** The month before today's IST month, YYYY-MM */
export function lastIstMonth(now: Date = new Date()): string {
  return shift(new Date(now.getTime() + IST_MS).toISOString().slice(0, 7), -1);
}

/** "November 2026" */
export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return `${LONG[m - 1]} ${y}`;
}

/** Last day of the month, YYYY-MM-DD */
export function monthEnd(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return `${month}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}`;
}

/** Ended months to pick from: last month first */
export function monthOptions(
  now: Date = new Date(),
  count = 12
): Array<{ value: string; label: string }> {
  const last = lastIstMonth(now);
  return Array.from({ length: count }, (_, i) => {
    const value = shift(last, -i);
    return { value, label: monthLabel(value) };
  });
}

/** "1–30 Nov", or "16 Nov" for one day (a range never leaves its month) */
export function dayRangeLabel(r: DayRange): string {
  const day = (d: string) => String(Number(d.slice(8, 10)));
  const mon = MONTHS[Number(r.to.slice(5, 7)) - 1];
  return r.from === r.to ? `${day(r.from)} ${mon}` : `${day(r.from)}–${day(r.to)} ${mon}`;
}

const WHY: Record<NotBilledWhy, string> = {
  'no-bill': 'No bill',
  'part-billed': 'Part-billed',
  failed: 'Could not price',
};

export const whyLabel = (why: NotBilledWhy): string => WHY[why];
