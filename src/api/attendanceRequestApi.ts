/**
 * @file RTK Query API for attendance requests (corrections and leave) and the caller's own month.
 */
import { baseApi } from './baseApi';
import type {
  ApiResponse,
  AttendanceRequest,
  AttendanceRequestView,
  CreateAttendanceRequestInput,
  MyAttendance,
  RequestState,
} from '../types';

/** A decision or new request changes requests, every attendance view, the dashboard and history */
const changed = [
  { type: 'AttendanceRequest' as const },
  { type: 'Attendance' as const },
  { type: 'Dashboard' as const },
  { type: 'AuditLog' as const },
  { type: 'Notification' as const },
];

export const attendanceRequestApi = baseApi.injectEndpoints({
  endpoints: builder => ({
    /** Requests the caller may see, newest first */
    getAttendanceRequests: builder.query<
      ApiResponse<AttendanceRequestView[]>,
      { businessId: string; state?: RequestState; employeeId?: string }
    >({
      query: ({ businessId, state, employeeId }) => ({
        url: `/businesses/${businessId}/attendance-requests`,
        params: { ...(state ? { state } : {}), ...(employeeId ? { employeeId } : {}) },
      }),
      providesTags: [{ type: 'AttendanceRequest' as const, id: 'LIST' }],
    }),

    /** Pending requests the caller can decide (tab badge) */
    getPendingRequestCount: builder.query<ApiResponse<{ count: number }>, { businessId: string }>({
      query: ({ businessId }) => `/businesses/${businessId}/attendance-requests/pending-count`,
      providesTags: [{ type: 'AttendanceRequest' as const, id: 'COUNT' }],
    }),

    /** The caller's own month: days, pay and requests */
    getMyAttendance: builder.query<
      ApiResponse<MyAttendance>,
      { businessId: string; month: string }
    >({
      query: ({ businessId, month }) => `/businesses/${businessId}/my-attendance?month=${month}`,
      providesTags: [
        { type: 'AttendanceRequest' as const, id: 'MINE' },
        { type: 'Attendance' as const, id: 'MINE' },
      ],
    }),

    createAttendanceRequest: builder.mutation<
      ApiResponse<AttendanceRequest>,
      { businessId: string; data: CreateAttendanceRequestInput }
    >({
      query: ({ businessId, data }) => ({
        url: `/businesses/${businessId}/attendance-requests`,
        method: 'POST',
        body: data,
      }),
      invalidatesTags: changed,
    }),

    cancelAttendanceRequest: builder.mutation<
      ApiResponse<AttendanceRequest>,
      { businessId: string; requestId: string }
    >({
      query: ({ businessId, requestId }) => ({
        url: `/businesses/${businessId}/attendance-requests/${requestId}/cancel`,
        method: 'POST',
        body: {},
      }),
      invalidatesTags: changed,
    }),

    approveAttendanceRequest: builder.mutation<
      ApiResponse<AttendanceRequest>,
      { businessId: string; requestId: string; note?: string }
    >({
      query: ({ businessId, requestId, note }) => ({
        url: `/businesses/${businessId}/attendance-requests/${requestId}/approve`,
        method: 'POST',
        body: note ? { note } : {},
      }),
      invalidatesTags: changed,
    }),

    rejectAttendanceRequest: builder.mutation<
      ApiResponse<AttendanceRequest>,
      { businessId: string; requestId: string; note?: string }
    >({
      query: ({ businessId, requestId, note }) => ({
        url: `/businesses/${businessId}/attendance-requests/${requestId}/reject`,
        method: 'POST',
        body: note ? { note } : {},
      }),
      invalidatesTags: changed,
    }),
  }),
});

export const {
  useGetAttendanceRequestsQuery,
  useGetPendingRequestCountQuery,
  useGetMyAttendanceQuery,
  useCreateAttendanceRequestMutation,
  useCancelAttendanceRequestMutation,
  useApproveAttendanceRequestMutation,
  useRejectAttendanceRequestMutation,
} = attendanceRequestApi;
