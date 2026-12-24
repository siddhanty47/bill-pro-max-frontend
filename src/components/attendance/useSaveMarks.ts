/**
 * @file Save attendance marks with an Undo toast. The team day updates at once (optimistic,
 * `bulkMarkAttendance`); a failed save puts it back and shows the error, with no Undo.
 */
import { useCallback } from 'react';
import { useBulkMarkAttendanceMutation } from '../../api/attendanceApi';
import { getErrorMessage } from '../../api/baseApi';
import { useToast } from '../ui';
import type { BulkAttendanceEntry } from '../../types';

/** A row's mark as it was, as the entry that puts it back */
export function restoreEntry(
  employeeId: string,
  date: string,
  was: { status: BulkAttendanceEntry['status']; overtimeHours: number; notes: string }
): BulkAttendanceEntry {
  return was.status === null
    ? { employeeId, date, status: null }
    : { employeeId, date, status: was.status, overtimeHours: was.overtimeHours, notes: was.notes };
}

export function useSaveMarks(businessId: string) {
  const [bulk, { isLoading }] = useBulkMarkAttendanceMutation();
  const toast = useToast();

  const save = useCallback(
    async (entries: BulkAttendanceEntry[], message: string, undo: BulkAttendanceEntry[]) => {
      try {
        await bulk({ businessId, entries }).unwrap();
      } catch (error) {
        toast.show(getErrorMessage(error), 'danger');
        return false;
      }
      toast.show(message, 'success', {
        action: {
          label: 'Undo',
          onClick: () => {
            bulk({ businessId, entries: undo })
              .unwrap()
              .catch(error => toast.show(getErrorMessage(error), 'danger'));
          },
        },
      });
      return true;
    },
    [bulk, businessId, toast]
  );

  return { save, isSaving: isLoading };
}
