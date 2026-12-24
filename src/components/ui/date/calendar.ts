/**
 * @fileoverview Pure date helpers for the date pickers
 * @description Every date is an IST day key (`YYYY-MM-DD`) and every month a
 * `YYYY-MM` key; maths goes through `utils/istDay`, never a local `Date`.
 */
import { addDays, weekStart } from '../../../utils/istDay';

const pad = (n: number) => String(n).padStart(2, '0');

/** Earlier years are typos (`0226` for `2026`), not dates anyone records here. */
const MIN_YEAR = 1900;

/** `2026-12-04` (or a full ISO time) → `04/12/2026`; anything else → `''`. */
export function formatDay(key: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(key ?? '');
  // Anything that isn't a day key (empty, or a scan's raw text) shows as empty.
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

const longDay = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
const longMonth = new Intl.DateTimeFormat('en-GB', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
const shortMonth = new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' });

const utc = (key: string) => new Date(`${key.length === 7 ? `${key}-01` : key}T00:00:00Z`);

/** `2026-12-17` → `17 December 2026` (calendar cell names). */
export const formatLongDay = (key: string): string => longDay.format(utc(key));

/** `2026-12` → `December 2026`. */
export const formatMonthLabel = (month: string): string => longMonth.format(utc(month));

/** `2026-03` → `Mar`. */
export const formatShortMonth = (month: string): string => shortMonth.format(utc(month));

const daysIn = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();

/**
 * Reads what someone typed as a day: `D/M`, `DD/MM`, `DDMM` (this year),
 * `DD/MM/YY` (20YY), `DD/MM/YYYY`, `DDMMYY`, `DDMMYYYY`, ISO `YYYY-MM-DD`; separators `/ - .`
 * or space. Null for anything that isn't a real day.
 */
export function parseTyped(text: string, today: string): string | null {
  const t = text.trim();
  if (!t) return null;
  let parts: string[];
  if (/^\d+$/.test(t)) {
    if (t.length === 4) parts = [t.slice(0, 2), t.slice(2)];
    else if (t.length === 6 || t.length === 8) parts = [t.slice(0, 2), t.slice(2, 4), t.slice(4)];
    else return null;
  } else {
    parts = t.split(/[/\-.\s]+/);
    if (parts.length < 2 || parts.length > 3 || parts.some(p => !/^\d{1,4}$/.test(p))) return null;
    // A pasted ISO day (`2026-12-01`): year first.
    if (parts.length === 3 && parts[0].length === 4) parts = [parts[2], parts[1], parts[0]];
  }
  const [d, m, y] = parts;
  if (d.length > 2 || m.length > 2) return null;
  let year: number;
  if (y === undefined) year = Number(today.slice(0, 4));
  else if (y.length === 2) year = 2000 + Number(y);
  else if (y.length === 4) year = Number(y);
  else return null;
  if (year < MIN_YEAR) return null;
  const month = Number(m);
  const day = Number(d);
  if (month < 1 || month > 12 || day < 1 || day > daysIn(year, month)) return null;
  return `${year}-${pad(month)}-${pad(day)}`;
}

/** The 42 day keys (6 weeks, Monday first) shown for a month. */
export function monthGrid(month: string): string[] {
  const start = weekStart(`${month}-01`);
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}

/** The month `n` months after `month` (negative for before). */
export function addMonths(month: string, n: number): string {
  const total = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 + n;
  return `${Math.floor(total / 12)}-${pad((total % 12) + 1)}`;
}

/** True when `key` is within the optional bounds (inclusive). Works for day and month keys. */
export function inRange(key: string, min?: string, max?: string): boolean {
  return !(min && key < min) && !(max && key > max);
}
