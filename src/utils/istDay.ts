/**
 * @file IST day keys (`YYYY-MM-DD`) for attendance screens. A key is a calendar day in India,
 * whatever the device's time zone; maths runs on UTC midnights of the key so it never shifts.
 */

const DAY_MS = 86_400_000;
const IST_OFFSET_MS = 330 * 60_000;

const fromKey = (key: string): number => Date.parse(`${key}T00:00:00Z`);
const toKey = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** Today's IST day key */
export const todayKey = (now: Date = new Date()): string => toKey(now.getTime() + IST_OFFSET_MS);

/** The day key `n` days after `key` (negative for before) */
export const addDays = (key: string, n: number): string => toKey(fromKey(key) + n * DAY_MS);

/** Weekday of a day key, 0 = Sunday */
export const weekdayOf = (key: string): number => new Date(fromKey(key)).getUTCDay();

/** Monday of the week a day key falls in */
export const weekStart = (key: string): string => addDays(key, -((weekdayOf(key) + 6) % 7));

/** The seven day keys (Monday to Sunday) of the week a day key falls in */
export const weekDays = (key: string): string[] => {
  const start = weekStart(key);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
};

/** Every day key of a month (month 1–12) */
export const monthKeys = (year: number, month: number): string[] => {
  const first = `${year}-${String(month).padStart(2, '0')}-01`;
  const days: string[] = [];
  for (let d = first; d.slice(0, 7) === first.slice(0, 7); d = addDays(d, 1)) days.push(d);
  return days;
};
