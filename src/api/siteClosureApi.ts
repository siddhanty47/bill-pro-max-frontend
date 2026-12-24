/**
 * Site closures: close a site without billing its last days, read a closure, reopen
 * (backend docs/features/site-closing.md).
 */
import { baseApi } from './baseApi';
import type { ApiResponse, ClosurePreview, CloseSiteInput, SiteClosure } from '../types';

/** Everything a close or reopen changes */
const CHANGED = [
  'SiteClosure',
  'NotBilled',
  'Agreement',
  'Party',
  'Challan',
  'Inventory',
  'Bill',
  'Deposit',
  'Payment',
  'Account',
  'Dashboard',
  'AuditLog',
  'SearchIndex',
] as const;

export const siteClosureApi = baseApi.injectEndpoints({
  endpoints: builder => ({
    getClosurePreview: builder.query<
      ClosurePreview,
      { businessId: string; agreementId: string; closeDate: string }
    >({
      query: ({ businessId, agreementId, closeDate }) => ({
        url: `/businesses/${businessId}/site-closures/preview`,
        params: { agreementId, closeDate },
      }),
      transformResponse: (response: ApiResponse<ClosurePreview>) => response.data,
      providesTags: ['SiteClosure', 'Bill', 'Challan', 'Deposit'],
    }),

    closeSite: builder.mutation<SiteClosure, { businessId: string; data: CloseSiteInput }>({
      query: ({ businessId, data }) => ({
        url: `/businesses/${businessId}/site-closures`,
        method: 'POST',
        body: data,
      }),
      transformResponse: (response: ApiResponse<SiteClosure>) => response.data,
      invalidatesTags: [...CHANGED],
    }),

    getSiteClosureByAgreement: builder.query<
      SiteClosure | null,
      { businessId: string; agreementId: string }
    >({
      query: ({ businessId, agreementId }) =>
        `/businesses/${businessId}/site-closures/by-agreement/${agreementId}`,
      transformResponse: (response: ApiResponse<SiteClosure | null>) => response.data,
      providesTags: ['SiteClosure'],
    }),

    reopenSite: builder.mutation<null, { businessId: string; closureId: string }>({
      query: ({ businessId, closureId }) => ({
        url: `/businesses/${businessId}/site-closures/${closureId}`,
        method: 'DELETE',
      }),
      invalidatesTags: [...CHANGED],
    }),
  }),
});

export const {
  useGetClosurePreviewQuery,
  useCloseSiteMutation,
  useGetSiteClosureByAgreementQuery,
  useReopenSiteMutation,
} = siteClosureApi;
