/**
 * @file RTK Query API for business holidays (off days for every employee).
 */
import { baseApi } from './baseApi';
import type { Holiday } from '../types';

/** A holiday change moves off days, so salaries and the dashboard change too */
const changedTags = [
  { type: 'Holiday' as const },
  { type: 'Attendance' as const },
  { type: 'Dashboard' as const },
  { type: 'AuditLog' as const },
];

export const holidayApi = baseApi.injectEndpoints({
  endpoints: builder => ({
    /** Holidays from `from` to `to` (YYYY-MM-DD, inclusive), by date */
    getHolidays: builder.query<Holiday[], { businessId: string; from: string; to: string }>({
      query: ({ businessId, from, to }) =>
        `/businesses/${businessId}/holidays?from=${from}&to=${to}`,
      transformResponse: (response: { data: Holiday[] }) => response.data,
      providesTags: [{ type: 'Holiday' as const }],
    }),

    createHoliday: builder.mutation<
      Holiday,
      { businessId: string; data: { date: string; name: string } }
    >({
      query: ({ businessId, data }) => ({
        url: `/businesses/${businessId}/holidays`,
        method: 'POST',
        body: data,
      }),
      transformResponse: (response: { data: Holiday }) => response.data,
      invalidatesTags: changedTags,
    }),

    updateHoliday: builder.mutation<
      Holiday,
      { businessId: string; id: string; data: { date?: string; name?: string } }
    >({
      query: ({ businessId, id, data }) => ({
        url: `/businesses/${businessId}/holidays/${id}`,
        method: 'PATCH',
        body: data,
      }),
      transformResponse: (response: { data: Holiday }) => response.data,
      invalidatesTags: changedTags,
    }),

    deleteHoliday: builder.mutation<void, { businessId: string; id: string }>({
      query: ({ businessId, id }) => ({
        url: `/businesses/${businessId}/holidays/${id}`,
        method: 'DELETE',
      }),
      invalidatesTags: changedTags,
    }),
  }),
});

export const {
  useGetHolidaysQuery,
  useCreateHolidayMutation,
  useUpdateHolidayMutation,
  useDeleteHolidayMutation,
} = holidayApi;
