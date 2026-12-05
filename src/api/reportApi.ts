/**
 * Report engine API: catalog, report data / PDF / CSV, run history.
 * Backend: routes/v1/report.ts (docs/features/reports.md).
 */
import { baseApi } from './baseApi';
import { downloadFile } from './downloadFile';
import { toPagedList } from './listPage';
import type {
  ApiResponse,
  PagedList,
  PaginatedResponse,
  ReportCatalogEntry,
  ReportFileFormat,
  ReportParams,
  ReportRun,
  ReportType,
  ReportData,
} from '../types';

export interface ReportArgs {
  businessId: string;
  type: ReportType;
  params: ReportParams;
}

/** Report params as a query string; empty values are not sent */
export function reportQuery(params: ReportParams): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== '' && value !== undefined) search.set(key, value);
  }
  return search.toString();
}

const reportUrl = ({ businessId, type, params }: ReportArgs, kind: 'data' | ReportFileFormat) =>
  `/businesses/${businessId}/reports/${type}/${kind}?${reportQuery(params)}`;

/** A run lands in the history: refetch it once the request succeeded */
async function refreshHistory(
  dispatch: (action: unknown) => unknown,
  queryFulfilled: Promise<unknown>
): Promise<void> {
  try {
    await queryFulfilled;
    dispatch(baseApi.util.invalidateTags(['ReportRun']));
  } catch {
    // failed runs are not recorded
  }
}

export const reportApi = baseApi.injectEndpoints({
  endpoints: builder => ({
    getReportCatalog: builder.query<ReportCatalogEntry[], { businessId: string }>({
      query: ({ businessId }) => `/businesses/${businessId}/reports/catalog`,
      transformResponse: (response: ApiResponse<ReportCatalogEntry[]>) => response.data,
    }),

    getReportData: builder.query<ReportData, ReportArgs>({
      query: args => reportUrl(args, 'data'),
      transformResponse: (response: ApiResponse<ReportData>) => response.data,
      onQueryStarted: (_args, { dispatch, queryFulfilled }) =>
        refreshHistory(dispatch, queryFulfilled),
    }),

    /** Fetch the PDF/CSV/Excel file and save it as `fileName` (the Blob stays out of the store) */
    downloadReport: builder.query<
      null,
      ReportArgs & { format: ReportFileFormat; fileName: string }
    >({
      queryFn: ({ format, fileName, ...args }, _api, _extra, baseQuery) =>
        downloadFile(reportUrl(args, format), fileName, baseQuery),
      keepUnusedDataFor: 0,
      onQueryStarted: (_args, { dispatch, queryFulfilled }) =>
        refreshHistory(dispatch, queryFulfilled),
    }),

    getReportRuns: builder.query<
      PagedList<ReportRun>,
      { businessId: string; page: number; type?: ReportType; partyId?: string }
    >({
      query: ({ businessId, page, type, partyId }) => ({
        url: `/businesses/${businessId}/reports/runs`,
        params: { page, ...(type ? { type } : {}), ...(partyId ? { partyId } : {}) },
      }),
      transformResponse: (response: PaginatedResponse<ReportRun>) => toPagedList(response),
      providesTags: ['ReportRun'],
    }),

    deleteReportRun: builder.mutation<void, { businessId: string; runId: string }>({
      query: ({ businessId, runId }) => ({
        url: `/businesses/${businessId}/reports/runs/${runId}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['ReportRun'],
    }),
  }),
});

export const {
  useGetReportCatalogQuery,
  useLazyGetReportDataQuery,
  useLazyDownloadReportQuery,
  useGetReportRunsQuery,
  useDeleteReportRunMutation,
} = reportApi;
