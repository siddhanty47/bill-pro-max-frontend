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
  AllocationPreview,
  AllocationPreviewInput,
  OpenDue,
  CashEntryInput,
  UpdateCashEntryInput,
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
          // Party-money kinds only: deposits received/refunded show in the party's deposits
          `/businesses/${businessId}/payments?partyId=${encodeURIComponent(partyId)}&ledgerKinds=true`,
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

    /** A party's opening balances and issued bills in payment order, with what is left */
    getOpenDues: builder.query<OpenDue[], { businessId: string; partyId: string }>({
      query: ({ businessId, partyId }) =>
        `/businesses/${businessId}/payments/open-dues?partyId=${encodeURIComponent(partyId)}`,
      transformResponse: (response: ApiResponse<OpenDue[]>) => response.data,
      providesTags: ['Payment', 'Bill', 'Party'],
    }),

    /** Where a new or edited receipt's money would go (saves nothing) */
    previewAllocation: builder.mutation<
      AllocationPreview,
      { businessId: string; data: AllocationPreviewInput }
    >({
      query: ({ businessId, data }) => ({
        url: `/businesses/${businessId}/payments/allocation-preview`,
        method: 'POST',
        body: data,
      }),
      transformResponse: (response: ApiResponse<AllocationPreview>) => response.data,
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

    /** Edit a payment; the party's money is applied to its dues again */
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

    /** Record an expense, other income, owner money or a transfer (no party) */
    createCashEntry: builder.mutation<Payment, { businessId: string; data: CashEntryInput }>({
      query: ({ businessId, data }) => ({
        url: `/businesses/${businessId}/payments/entries`,
        method: 'POST',
        body: data,
      }),
      transformResponse: (response: ApiResponse<Payment>) => response.data,
      invalidatesTags: ['Payment', 'Account', 'Dashboard', 'AuditLog'],
    }),

    /** Edit one of those entries */
    updateCashEntry: builder.mutation<
      Payment,
      { businessId: string; entryId: string; data: UpdateCashEntryInput }
    >({
      query: ({ businessId, entryId, data }) => ({
        url: `/businesses/${businessId}/payments/entries/${entryId}`,
        method: 'PATCH',
        body: data,
      }),
      transformResponse: (response: ApiResponse<Payment>) => response.data,
      invalidatesTags: (_r, _e, { entryId }) => [
        { type: 'Payment', id: entryId },
        'Payment',
        'Account',
        'Dashboard',
        'AuditLog',
      ],
    }),

    /** Delete a payment; the party's money is applied to its dues again */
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
  useGetOpenDuesQuery,
  usePreviewAllocationMutation,
  useCreatePaymentMutation,
  useUpdatePaymentMutation,
  useDeletePaymentMutation,
  useCreateCashEntryMutation,
  useUpdateCashEntryMutation,
} = paymentApi;
