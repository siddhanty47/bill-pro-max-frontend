/**
 * Payment API endpoints
 */
import { baseApi } from './baseApi';
import { fetchAllPages } from './fetchAllPages';
import type {
  Payment,
  CreatePaymentInput,
  UpdatePaymentInput,
  PaymentStats,
  ApiResponse,
} from '../types';

export const paymentApi = baseApi.injectEndpoints({
  endpoints: builder => ({
    getPayments: builder.query<Payment[], string>({
      queryFn: (businessId, _api, _extra, baseQuery) =>
        fetchAllPages<Payment>(`/businesses/${businessId}/payments`, baseQuery),
      providesTags: ['Payment'],
    }),

    getPaymentsByParty: builder.query<Payment[], { businessId: string; partyId: string }>({
      queryFn: ({ businessId, partyId }, _api, _extra, baseQuery) =>
        fetchAllPages<Payment>(
          `/businesses/${businessId}/payments?partyId=${encodeURIComponent(partyId)}`,
          baseQuery
        ),
      providesTags: ['Payment'],
    }),

    getPaymentsByBill: builder.query<Payment[], { businessId: string; billId: string }>({
      queryFn: ({ businessId, billId }, _api, _extra, baseQuery) =>
        fetchAllPages<Payment>(
          `/businesses/${businessId}/payments?billId=${encodeURIComponent(billId)}`,
          baseQuery
        ),
      providesTags: (_result, _error, { billId }) => ['Payment', { type: 'Bill', id: billId }],
    }),

    getPayment: builder.query<Payment, { businessId: string; paymentId: string }>({
      query: ({ businessId, paymentId }) => `/businesses/${businessId}/payments/${paymentId}`,
      transformResponse: (response: ApiResponse<Payment>) => response.data,
      providesTags: (_result, _error, { paymentId }) => [{ type: 'Payment', id: paymentId }],
    }),

    getPaymentStats: builder.query<PaymentStats, string>({
      query: businessId => `/businesses/${businessId}/payments/stats`,
      transformResponse: (response: ApiResponse<PaymentStats>) => response.data,
    }),

    createPayment: builder.mutation<Payment, { businessId: string; data: CreatePaymentInput }>({
      query: ({ businessId, data }) => ({
        url: `/businesses/${businessId}/payments`,
        method: 'POST',
        body: data,
      }),
      transformResponse: (response: ApiResponse<Payment>) => response.data,
      invalidatesTags: ['Payment', 'Bill', 'AuditLog', 'Dashboard', 'YearClose'],
    }),

    /** Edit a payment; a bill payment moves the bill's paid amount by the difference */
    updatePayment: builder.mutation<
      Payment,
      { businessId: string; paymentId: string; data: UpdatePaymentInput }
    >({
      query: ({ businessId, paymentId, data }) => ({
        url: `/businesses/${businessId}/payments/${paymentId}`,
        method: 'PATCH',
        body: data,
      }),
      transformResponse: (response: ApiResponse<Payment>) => response.data,
      invalidatesTags: (_r, _e, { paymentId }) => [
        { type: 'Payment', id: paymentId },
        'Payment',
        'Bill',
        'Party',
        'AuditLog',
        'Dashboard',
        'YearClose',
      ],
    }),

    /** Delete a payment; its amount comes off the bill */
    deletePayment: builder.mutation<{ id: string }, { businessId: string; paymentId: string }>({
      query: ({ businessId, paymentId }) => ({
        url: `/businesses/${businessId}/payments/${paymentId}`,
        method: 'DELETE',
      }),
      transformResponse: (response: ApiResponse<{ id: string }>) => response.data,
      invalidatesTags: ['Payment', 'Bill', 'Party', 'AuditLog', 'Dashboard', 'YearClose'],
    }),
  }),
});

export const {
  useGetPaymentsQuery,
  useGetPaymentsByPartyQuery,
  useGetPaymentsByBillQuery,
  useGetPaymentQuery,
  useGetPaymentStatsQuery,
  useCreatePaymentMutation,
  useUpdatePaymentMutation,
  useDeletePaymentMutation,
} = paymentApi;
