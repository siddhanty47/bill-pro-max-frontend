/**
 * @file RTK Query API for employee attendance tracking.
 */
import { baseApi } from './baseApi';
import type {
  Attendance,
  AttendanceMarks,
  AttendanceSummary,
  BulkAttendanceEntry,
  BulkAttendanceResult,
  EmployeeMonthView,
  MarkAttendanceInput,
  SalaryBreakdown,
  TeamDay,
} from '../types';

/** A team day with some entries applied, counts worked out again (unmarked working day = present) */
export function applyEntries(day: TeamDay, entries: BulkAttendanceEntry[]): TeamDay {
  const rows = day.rows.map(row => {
    const e = entries.find(x => x.employeeId === row.employeeId && x.date === day.date);
    if (!e) return row;
    if (e.status === null) return { ...row, status: null, overtimeHours: 0, notes: '' };
    return {
      ...row,
      status: e.status,
      // Overtime belongs to a present day; the server stores 0 for any other status
      overtimeHours: e.status === 'present' ? (e.overtimeHours ?? row.overtimeHours) : 0,
      notes: e.notes ?? row.notes,
    };
  });
  const counts = { present: 0, absent: 0, halfDay: 0, leave: 0, overtimeHours: 0 };
  for (const r of rows) {
    if (r.status === 'present' || (r.status === null && !r.isOffDay)) counts.present += 1;
    if (r.status === 'absent') counts.absent += 1;
    if (r.status === 'half-day') counts.halfDay += 1;
    if (r.status === 'leave') counts.leave += 1;
    counts.overtimeHours += r.overtimeHours;
  }
  return { ...day, rows, counts };
}

export const attendanceApi = baseApi.injectEndpoints({
  endpoints: builder => ({
    /** Get attendance records for an employee within a date range */
    getAttendance: builder.query<
      { success: boolean; data: Attendance[] },
      { businessId: string; employeeId: string; startDate: string; endDate: string }
    >({
      query: ({ businessId, employeeId, startDate, endDate }) =>
        `/businesses/${businessId}/employees/${employeeId}/attendance?startDate=${startDate}&endDate=${endDate}`,
      providesTags: (_result, _error, { employeeId }) => [
        { type: 'Attendance' as const, id: employeeId },
      ],
    }),

    /** Get month summary for an employee */
    getAttendanceSummary: builder.query<
      { success: boolean; data: AttendanceSummary },
      { businessId: string; employeeId: string; month: number; year: number }
    >({
      query: ({ businessId, employeeId, month, year }) =>
        `/businesses/${businessId}/employees/${employeeId}/attendance/summary?month=${month}&year=${year}`,
      providesTags: (_result, _error, { employeeId }) => [
        { type: 'Attendance' as const, id: employeeId },
      ],
    }),

    /** Get salary breakdown for a month */
    getSalaryBreakdown: builder.query<
      { success: boolean; data: SalaryBreakdown },
      { businessId: string; employeeId: string; month: number; year: number }
    >({
      query: ({ businessId, employeeId, month, year }) =>
        `/businesses/${businessId}/employees/${employeeId}/attendance/salary-breakdown?month=${month}&year=${year}`,
      providesTags: (_result, _error, { employeeId }) => [
        { type: 'Attendance' as const, id: employeeId },
      ],
    }),

    /** Mark attendance for a date (upsert) */
    markAttendance: builder.mutation<
      { success: boolean; data: Attendance },
      { businessId: string; employeeId: string; data: MarkAttendanceInput }
    >({
      query: ({ businessId, employeeId, data }) => ({
        url: `/businesses/${businessId}/employees/${employeeId}/attendance`,
        method: 'POST',
        body: data,
      }),
      invalidatesTags: (_result, _error, { employeeId }) => [
        { type: 'Attendance' as const, id: employeeId },
        { type: 'AuditLog' as const },
      ],
    }),

    /** Delete attendance record for a date */
    deleteAttendance: builder.mutation<
      { success: boolean; data: Attendance },
      { businessId: string; employeeId: string; date: string }
    >({
      query: ({ businessId, employeeId, date }) => ({
        url: `/businesses/${businessId}/employees/${employeeId}/attendance/${date}`,
        method: 'DELETE',
      }),
      invalidatesTags: (_result, _error, { employeeId }) => [
        { type: 'Attendance' as const, id: employeeId },
        { type: 'AuditLog' as const },
      ],
    }),

    /** Every active employee's mark for one IST day (the marking screen) */
    getTeamDay: builder.query<
      { success: boolean; data: TeamDay },
      { businessId: string; date: string }
    >({
      query: ({ businessId, date }) => `/businesses/${businessId}/attendance/day?date=${date}`,
      providesTags: (_result, _error, { date }) => [
        { type: 'Attendance' as const, id: `day-${date}` },
        { type: 'Attendance' as const, id: 'LIST' },
      ],
    }),

    /** Absent / half / leave / overtime per date, holidays and default weekly offs (week strip) */
    getAttendanceMarks: builder.query<
      { success: boolean; data: AttendanceMarks },
      { businessId: string; from: string; to: string }
    >({
      query: ({ businessId, from, to }) =>
        `/businesses/${businessId}/attendance/marks?from=${from}&to=${to}`,
      providesTags: [{ type: 'Attendance' as const, id: 'MARKS' }],
    }),

    /** One employee's month: every day with its mark, paid leave, and the salary breakdown */
    getEmployeeMonth: builder.query<
      { success: boolean; data: EmployeeMonthView },
      { businessId: string; employeeId: string; month: number; year: number }
    >({
      query: ({ businessId, employeeId, month, year }) =>
        `/businesses/${businessId}/employees/${employeeId}/attendance/month?month=${month}&year=${year}`,
      providesTags: (_result, _error, { employeeId }) => [
        { type: 'Attendance' as const, id: employeeId },
      ],
    }),

    /**
     * Save many marks at once (`status: null` removes a mark). Cached team days are patched at
     * once; a failed save puts its own changes back and refetches those days. The day itself is
     * not refetched on success.
     */
    bulkMarkAttendance: builder.mutation<
      { success: boolean; data: BulkAttendanceResult },
      { businessId: string; entries: BulkAttendanceEntry[] }
    >({
      query: ({ businessId, entries }) => ({
        url: `/businesses/${businessId}/attendance/bulk`,
        method: 'PUT',
        body: { entries },
      }),
      async onQueryStarted({ businessId, entries }, { dispatch, queryFulfilled }) {
        const dates = [...new Set(entries.map(e => e.date))];
        // Patch only the changed rows and the counts, field by field, so undoing one failed save
        // never puts back rows another save changed meanwhile
        const patches = dates.map(date =>
          dispatch(
            attendanceApi.util.updateQueryData('getTeamDay', { businessId, date }, draft => {
              const next = applyEntries(draft.data, entries);
              next.rows.forEach((row, i) => {
                if (row !== draft.data.rows[i]) Object.assign(draft.data.rows[i], row);
              });
              Object.assign(draft.data.counts, next.counts);
            })
          )
        );
        try {
          await queryFulfilled;
        } catch {
          patches.forEach(p => p.undo());
          // Counts and rows may have moved since; read the days again from the server
          dispatch(
            attendanceApi.util.invalidateTags(
              dates.map(date => ({ type: 'Attendance' as const, id: `day-${date}` }))
            )
          );
        }
      },
      invalidatesTags: (_result, _error, { entries }) => [
        { type: 'Attendance' as const, id: 'MARKS' },
        ...[...new Set(entries.map(e => e.employeeId))].map(id => ({
          type: 'Attendance' as const,
          id,
        })),
        { type: 'Dashboard' as const },
        { type: 'AuditLog' as const },
      ],
    }),
  }),
});

export const {
  useGetAttendanceQuery,
  useGetAttendanceSummaryQuery,
  useGetSalaryBreakdownQuery,
  useMarkAttendanceMutation,
  useDeleteAttendanceMutation,
  useGetTeamDayQuery,
  useGetAttendanceMarksQuery,
  useGetEmployeeMonthQuery,
  useBulkMarkAttendanceMutation,
} = attendanceApi;
