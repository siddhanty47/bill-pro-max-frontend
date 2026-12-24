import type { AttendanceStatus } from '../../types';

/** One change to an employee's day: a status (null clears the mark), overtime, note */
export type MarkChange = {
  status: AttendanceStatus | null;
  overtimeHours?: number;
  notes?: string;
};

const DONE: Record<string, string> = {
  present: 'marked present',
  absent: 'marked absent',
  'half-day': 'marked on half day',
  leave: 'marked on leave',
};

/** Toast text after a change, e.g. "Ravi marked absent" */
export function changeMessage(name: string, change: MarkChange): string {
  if (change.status === null) return `Mark cleared for ${name}`;
  if ((change.overtimeHours ?? 0) > 0)
    return `${name} ${DONE[change.status]}, ${change.overtimeHours}h overtime`;
  return `${name} ${DONE[change.status]}`;
}
