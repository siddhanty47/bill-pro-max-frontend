/**
 * Bill API endpoints
 */
import { downloadFile } from './downloadFile';
import { baseApi } from './baseApi';
import { fetchAllPages } from './fetchAllPages';
import { listParams, toPagedList } from './listPage';
import { OUT_OF_DATE_FILTER } from '../types';
import type {
  Bill,
  BulkRefreshResult,
  GenerateBillInput,
  BulkGenerateBillInput,
  BillGenerationResponse,
  ApiResponse,
  PaginatedResponse,
  PagedList,
  ListPageArgs,
  NotBilledList,
  CreateBillSkipInput,
} from '../types';

export const billApi = baseApi.injectEndpoints({
  endpoints: builder => ({
    getBills: builder.query<Bill[], string>({
      queryFn: (businessId, _api, _extra, baseQuery) =>
        fetchAllPages<Bill>(`/businesses/${businessId}/bills`, baseQuery),
      providesTags: ['Bill'],
    }),

    getBill: builder.query<Bill, { businessId: string; billId: string }>({
      query: ({ businessId, billId }) => `/businesses/${businessId}/bills/${billId}`,
      transformResponse: (response: ApiResponse<Bill>) => response.data,
      providesTags: (_result, _error, { billId }) => [{ type: 'Bill', id: billId }],
    }),

    /** One page of bills, filtered and searched on the server (Bills page). */
    getBillsPage: builder.query<PagedList<Bill>, ListPageArgs>({
      query: ({ businessId, page, pageSize, search, status, sortBy, sortOrder }) => ({
        url: `/businesses/${businessId}/bills`,
        params: listParams(
          status === OUT_OF_DATE_FILTER
            ? { page, pageSize, search, outOfDate: 'true', sortBy, sortOrder }
            : { page, pageSize, search, status, sortBy, sortOrder }
        ),
      }),
      transformResponse: (response: PaginatedResponse<Bill>) => toPagedList(response),
      providesTags: ['Bill'],
    }),

    getOverdueBills: builder.query<Bill[], string>({
      query: businessId => `/businesses/${businessId}/bills/overdue`,
      transformResponse: (response: ApiResponse<Bill[]>) => response.data,
      providesTags: ['Bill'],
    }),

    getBillsByParty: builder.query<Bill[], { businessId: string; partyId: string }>({
      queryFn: ({ businessId, partyId }, _api, _extra, baseQuery) =>
        fetchAllPages<Bill>(
          `/businesses/${businessId}/bills?partyId=${encodeURIComponent(partyId)}`,
          baseQuery
        ),
      providesTags: ['Bill'],
    }),

    getPaymentSummary: builder.query<
      { totalDue: number; totalPaid: number; overdue: number },
      string
    >({
      query: businessId => `/businesses/${businessId}/bills/payment-summary`,
      transformResponse: (
        response: ApiResponse<{ totalDue: number; totalPaid: number; overdue: number }>
      ) => response.data,
    }),

    getNextBillNumber: builder.query<
      string,
      { businessId: string; partyId: string; agreementId: string; periodStart: string }
    >({
      query: ({ businessId, partyId, agreementId, periodStart }) =>
        `/businesses/${businessId}/bills/next-number?partyId=${encodeURIComponent(partyId)}&agreementId=${encodeURIComponent(agreementId)}&periodStart=${encodeURIComponent(periodStart)}`,
      transformResponse: (response: ApiResponse<string>) => response.data,
      providesTags: ['Bill'],
    }),

    generateBill: builder.mutation<
      BillGenerationResponse,
      { businessId: string; data: GenerateBillInput }
    >({
      query: ({ businessId, data }) => ({
        url: `/businesses/${businessId}/bills/generate`,
        method: 'POST',
        body: data,
      }),
      transformResponse: (response: ApiResponse<BillGenerationResponse>) => response.data,
      invalidatesTags: ['Bill', 'AuditLog', 'Dashboard'],
    }),

    getNotBilled: builder.query<NotBilledList, { businessId: string; month?: string }>({
      query: ({ businessId, month }) => ({
        url: `/businesses/${businessId}/bills/not-billed`,
        params: month ? { month } : undefined,
      }),
      transformResponse: (response: ApiResponse<NotBilledList>) => response.data,
      // Own tag, not 'Bill': every fetch prices each site, so it reloads only on open, skip,
      // undo and the end of a generate batch
      providesTags: ['NotBilled'],
    }),

    skipNotBilled: builder.mutation<
      { skipId: string },
      { businessId: string; data: CreateBillSkipInput }
    >({
      query: ({ businessId, data }) => ({
        url: `/businesses/${businessId}/bills/not-billed/skips`,
        method: 'POST',
        body: data,
      }),
      transformResponse: (response: ApiResponse<{ skipId: string }>) => response.data,
      invalidatesTags: ['NotBilled', 'Dashboard', 'AuditLog'],
    }),

    undoSkipNotBilled: builder.mutation<void, { businessId: string; skipId: string }>({
      query: ({ businessId, skipId }) => ({
        url: `/businesses/${businessId}/bills/not-billed/skips/${skipId}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['NotBilled', 'Dashboard', 'AuditLog'],
    }),

    bulkGenerateBills: builder.mutation<
      BillGenerationResponse,
      { businessId: string; data: BulkGenerateBillInput }
    >({
      query: ({ businessId, data }) => ({
        url: `/businesses/${businessId}/bills/bulk-generate`,
        method: 'POST',
        body: data,
      }),
      transformResponse: (response: ApiResponse<BillGenerationResponse>) => response.data,
      invalidatesTags: ['Bill', 'AuditLog', 'Dashboard'],
    }),

    updateBillStatus: builder.mutation<
      Bill,
      {
        businessId: string;
        billId: string;
        status: Bill['status'];
        /** Issuing a bill with negative stock needs this */
        acknowledgeNegative?: boolean;
      }
    >({
      query: ({ businessId, billId, status, acknowledgeNegative }) => ({
        url: `/businesses/${businessId}/bills/${billId}/status`,
        method: 'PATCH',
        body: acknowledgeNegative === undefined ? { status } : { status, acknowledgeNegative },
      }),
      transformResponse: (response: ApiResponse<Bill>) => response.data,
      invalidatesTags: (_result, _error, { billId }) => [
        { type: 'Bill', id: billId },
        'Bill',
        // Issuing a draft re-applies the party's payments
        'Payment',
        'AuditLog',
        'Dashboard',
        'YearClose',
      ],
    }),

    /** Re-price a draft bill from current data (clears its drift). */
    refreshBill: builder.mutation<Bill, { businessId: string; billId: string }>({
      query: ({ businessId, billId }) => ({
        url: `/businesses/${businessId}/bills/${billId}/refresh`,
        method: 'POST',
      }),
      transformResponse: (response: ApiResponse<Bill>) => response.data,
      invalidatesTags: (_result, _error, { billId }) => [
        { type: 'Bill', id: billId },
        'Bill',
        'AuditLog',
        'Dashboard',
      ],
    }),

    /** Refresh out-of-date drafts: `billIds`, or every out-of-date draft when omitted. */
    bulkRefreshBills: builder.mutation<
      BulkRefreshResult,
      { businessId: string; billIds?: string[] }
    >({
      query: ({ businessId, billIds }) => ({
        url: `/businesses/${businessId}/bills/bulk-refresh`,
        method: 'POST',
        body: billIds ? { billIds } : {},
      }),
      transformResponse: (response: ApiResponse<BulkRefreshResult>) => response.data,
      invalidatesTags: ['Bill', 'AuditLog', 'Dashboard'],
    }),

    /** Delete a draft or cancelled bill (issued bills can never be deleted). */
    deleteBill: builder.mutation<void, { businessId: string; billId: string }>({
      query: ({ businessId, billId }) => ({
        url: `/businesses/${businessId}/bills/${billId}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Bill', 'AuditLog', 'Dashboard'],
    }),

    sendBillEmail: builder.mutation<
      void,
      { businessId: string; billId: string; acknowledgeNegative?: boolean }
    >({
      query: ({ businessId, billId, acknowledgeNegative }) => ({
        url: `/businesses/${businessId}/bills/${billId}/send`,
        method: 'POST',
        ...(acknowledgeNegative === undefined ? {} : { body: { acknowledgeNegative } }),
      }),
      invalidatesTags: (_result, _error, { billId }) => [
        { type: 'Bill', id: billId },
        'Bill',
        'Payment',
        'Dashboard',
        'YearClose',
      ],
    }),

    /** Fetch the bill invoice PDF and save it as `fileName` (the Blob stays out of the store) */
    downloadBillPdf: builder.query<null, { businessId: string; billId: string; fileName: string }>({
      queryFn: ({ businessId, billId, fileName }, _api, _extra, baseQuery) =>
        downloadFile(`/businesses/${businessId}/bills/${billId}/pdf`, fileName, baseQuery),
      keepUnusedDataFor: 0,
    }),
  }),
});

export const {
  useGetBillsQuery,
  useGetBillsPageQuery,
  useLazyGetBillsPageQuery,
  useGetBillQuery,
  useGetOverdueBillsQuery,
  useGetPaymentSummaryQuery,
  useGetBillsByPartyQuery,
  useGetNextBillNumberQuery,
  useGenerateBillMutation,
  useBulkGenerateBillsMutation,
  useGetNotBilledQuery,
  useSkipNotBilledMutation,
  useUndoSkipNotBilledMutation,
  useUpdateBillStatusMutation,
  useRefreshBillMutation,
  useBulkRefreshBillsMutation,
  useDeleteBillMutation,
  useSendBillEmailMutation,
  useLazyDownloadBillPdfQuery,
} = billApi;
