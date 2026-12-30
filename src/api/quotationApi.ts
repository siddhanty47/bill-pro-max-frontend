/**
 * Quotation API endpoints (draft agreements; "mark active" turns one into an agreement)
 */
import { baseApi } from './baseApi';
import { withGate, unwrapGated, gatedTags } from './changeGate';
import { listParams, toPagedList } from './listPage';
import { downloadFile } from './downloadFile';
import type {
  Quotation,
  QuotationListArgs,
  CreateQuotationInput,
  UpdateQuotationInput,
  ConvertQuotationInput,
  ConvertQuotationResult,
  ApiResponse,
  PaginatedResponse,
  PagedList,
  GateArgs,
  DryRunResult,
} from '../types';

const base = (businessId: string): string => `/businesses/${businessId}/quotations`;

export const quotationApi = baseApi.injectEndpoints({
  endpoints: builder => ({
    /** One page of quotations, newest first */
    getQuotations: builder.query<PagedList<Quotation>, QuotationListArgs>({
      query: ({ businessId, status, partyId, q, page, limit, sortBy, sortOrder }) => ({
        url: base(businessId),
        params: listParams({ status, partyId, q, page, limit, sortBy, sortOrder }),
      }),
      transformResponse: (response: PaginatedResponse<Quotation>) => toPagedList(response),
      providesTags: ['Quotation'],
    }),

    getQuotation: builder.query<Quotation, { businessId: string; id: string }>({
      query: ({ businessId, id }) => `${base(businessId)}/${id}`,
      transformResponse: (response: ApiResponse<Quotation>) => response.data,
      providesTags: (_result, _error, { id }) => [{ type: 'Quotation', id }],
    }),

    /** A new party or site named in the body is created too, so Party and search refresh */
    createQuotation: builder.mutation<
      Quotation,
      { businessId: string; data: CreateQuotationInput }
    >({
      query: ({ businessId, data }) => ({ url: base(businessId), method: 'POST', body: data }),
      transformResponse: (response: ApiResponse<Quotation>) => response.data,
      invalidatesTags: ['Quotation', 'Party', 'AuditLog', 'SearchIndex'],
    }),

    updateQuotation: builder.mutation<
      Quotation,
      { businessId: string; id: string; data: UpdateQuotationInput }
    >({
      query: ({ businessId, id, data }) => ({
        url: `${base(businessId)}/${id}`,
        method: 'PATCH',
        body: data,
      }),
      transformResponse: (response: ApiResponse<Quotation>) => response.data,
      invalidatesTags: ['Quotation', 'Party', 'AuditLog', 'SearchIndex'],
    }),

    /** New open quote with the same party, site, terms and rates */
    duplicateQuotation: builder.mutation<Quotation, { businessId: string; id: string }>({
      query: ({ businessId, id }) => ({
        url: `${base(businessId)}/${id}/duplicate`,
        method: 'POST',
      }),
      transformResponse: (response: ApiResponse<Quotation>) => response.data,
      invalidatesTags: ['Quotation', 'AuditLog'],
    }),

    declineQuotation: builder.mutation<
      Quotation,
      { businessId: string; id: string; reason?: string }
    >({
      query: ({ businessId, id, reason }) => ({
        url: `${base(businessId)}/${id}/decline`,
        method: 'POST',
        body: reason ? { reason } : {},
      }),
      transformResponse: (response: ApiResponse<Quotation>) => response.data,
      invalidatesTags: ['Quotation', 'AuditLog'],
    }),

    deleteQuotation: builder.mutation<void, { businessId: string; id: string }>({
      query: ({ businessId, id }) => ({ url: `${base(businessId)}/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Quotation', 'AuditLog'],
    }),

    /**
     * Mark active: creates the agreement (or hands over the site's live one). With `dryRun`
     * it returns the impact report and writes nothing.
     */
    convertQuotation: builder.mutation<
      ConvertQuotationResult | DryRunResult,
      { businessId: string; id: string; data?: ConvertQuotationInput } & GateArgs
    >({
      query: ({ businessId, id, data, ...gate }) => ({
        url: `${base(businessId)}/${id}/convert`,
        method: 'POST',
        ...withGate(gate, data),
      }),
      transformResponse: unwrapGated<ConvertQuotationResult>,
      invalidatesTags: gatedTags(() => [
        'Quotation',
        'Agreement',
        'Party',
        'Bill',
        'BillNote',
        'AuditLog',
        'SearchIndex',
        'Dashboard',
      ]),
    }),

    /** Fetch the quotation PDF and save it as `fileName`; the query's data is `null` */
    downloadQuotationPdf: builder.query<null, { businessId: string; id: string; fileName: string }>(
      {
        queryFn: ({ businessId, id, fileName }, _api, _extra, baseQuery) =>
          downloadFile(`${base(businessId)}/${id}/pdf`, fileName, baseQuery),
        keepUnusedDataFor: 0,
      }
    ),
  }),
});

export const {
  useGetQuotationsQuery,
  useGetQuotationQuery,
  useCreateQuotationMutation,
  useUpdateQuotationMutation,
  useDuplicateQuotationMutation,
  useDeclineQuotationMutation,
  useDeleteQuotationMutation,
  useConvertQuotationMutation,
  useLazyDownloadQuotationPdfQuery,
} = quotationApi;
