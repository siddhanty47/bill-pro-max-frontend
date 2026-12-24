import type { AttendanceStatus } from '../../types';

/** One change to an employee's day: a status (null clears the mark), overtime, note */
export type MarkChange = {
  status: AttendanceStatus | null;
  overtimeHours?: number;
  notes?: string;
};
