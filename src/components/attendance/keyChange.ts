import type { AttendanceStatus, TeamDayRow } from '../../types';
import type { MarkChange } from './markChange';

const KEY_STATUS: Record<string, AttendanceStatus> = {
  p: 'present',
  a: 'absent',
  h: 'half-day',
  l: 'leave',
};

export const typing = (el: EventTarget): boolean =>
  el instanceof HTMLElement &&
  (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));

/** What a key does to a row (same toggle rule as the buttons); null = nothing */
export function keyChange(row: TeamDayRow, key: string): MarkChange | null {
  const status = KEY_STATUS[key.toLowerCase()];
  if (status) {
    if (row.status === status) return { status: null };
    if (status === 'present' && row.status === null && !row.isOffDay) return null;
    return { status };
  }
  if (/^[0-9]$/.test(key)) {
    const hours = Number(key);
    if (hours === row.overtimeHours) return null;
    // Overtime belongs to a present day: hours on any other mark mean the person worked
    return { status: 'present', overtimeHours: hours };
  }
  return null;
}
