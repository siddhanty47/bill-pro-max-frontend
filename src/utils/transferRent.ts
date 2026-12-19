import type { RentDay } from '../types';
import { formatDate } from './format';

/** The calendar day `days` after an ISO date, as YYYY-MM-DD (dates are stored as UTC midnight). */
function shiftDay(date: string, days: number): string {
  const d = new Date(`${date.slice(0, 10)}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Who pays rent for the day of a transfer, with the dates spelled out. */
export function rentDayText(date: string, choice: RentDay): string {
  if (!date) return '';
  const day = (offset: number) => formatDate(shiftDay(date, offset));
  if (choice === 'both') return `Both sites pay for ${day(0)}`;
  const [last, first] = choice === 'receiving' ? [-1, 0] : [0, 1];
  return `Sending site pays to ${day(last)}, receiving site pays from ${day(first)}`;
}
