/** Labels for attendance requests (kept out of the component files for react-refresh). */
import type { AttendanceStatus } from '../../types';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const parts = (day: string): { d: number; m: string } => ({
  d: Number(day.slice(8, 10)),
  m: MONTHS[Number(day.slice(5, 7)) - 1],
});

/** `26 Dec`, `26–28 Dec`, `30 Dec – 2 Jan` */
export function rangeLabel(from: string, to: string): string {
  const a = parts(from);
  if (from === to) return `${a.d} ${a.m}`;
  const b = parts(to);
  if (from.slice(0, 7) === to.slice(0, 7)) return `${a.d}–${b.d} ${b.m}`;
  return `${a.d} ${a.m} – ${b.d} ${b.m}`;
}

const ASKED: Record<AttendanceStatus, string> = {
  present: 'Present',
  absent: 'Absent',
  'half-day': 'Half day',
  leave: 'Leave',
};

export const askedLabel = (status: AttendanceStatus): string => ASKED[status];
