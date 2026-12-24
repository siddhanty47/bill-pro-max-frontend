import type { MonthDay } from '../../types';
import { dayLabel } from './dayLabel';

/** What a day says, for screen readers and the cell's tag */
export function describeDay(d: MonthDay): { label: string; tag: string } {
  const parts = [dayLabel(d.date)];
  let tag = '';
  if (d.holiday) parts.push(d.holiday);
  if (d.status === null && d.isOffDay && !d.holiday) parts.push('off');
  if (d.status === 'present') {
    parts.push(d.isOffDay ? 'off day worked' : 'present');
    if (d.isOffDay) tag = 'W';
  }
  if (d.status === 'absent') {
    parts.push('absent');
    tag = 'A';
  }
  if (d.status === 'half-day') {
    parts.push('half day');
    tag = '½';
  }
  if (d.status === 'leave') {
    parts.push(d.paidLeave === undefined ? 'leave' : `leave (${d.paidLeave ? 'paid' : 'unpaid'})`);
    tag = d.paidLeave === false ? 'UL' : 'L';
  }
  if (d.overtimeHours > 0) parts.push(`${d.overtimeHours}h overtime`);
  if (d.pendingRequestId) parts.push('request pending');
  return { label: parts.join(', '), tag };
}
