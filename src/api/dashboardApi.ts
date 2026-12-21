/**
 * Dashboard insights API endpoints
 */
import { baseApi } from './baseApi';
import type {
  ApiResponse,
  DashboardMetric,
  DashboardSummary,
  MonthToDate,
  NavCounts,
  RangeKey,
  SeriesResponse,
} from '../types';

export const dashboardApi = baseApi.injectEndpoints({
  endpoints: builder => ({
    getNavCounts: builder.query<NavCounts, string>({
      query: businessId => `/businesses/${businessId}/dashboard/nav-counts`,
      transformResponse: (response: ApiResponse<NavCounts>) => response.data,
      providesTags: ['Dashboard'],
    }),

    getDashboardSummary: builder.query<DashboardSummary, string>({
      query: businessId => `/businesses/${businessId}/dashboard/summary`,
      transformResponse: (response: ApiResponse<DashboardSummary>) => response.data,
      providesTags: ['Dashboard'],
    }),

    // Prices every live site, so no tag: edits do not re-price it. Callers refresh it on open
    // once it is a few minutes old (`MONTH_TO_DATE_MAX_AGE`).
    getMonthToDate: builder.query<MonthToDate, string>({
      query: businessId => `/businesses/${businessId}/dashboard/month-to-date`,
      transformResponse: (response: ApiResponse<MonthToDate>) => response.data,
    }),

    getDashboardSeries: builder.query<
      SeriesResponse,
      { businessId: string; metric: DashboardMetric; range: RangeKey }
    >({
      query: ({ businessId, metric, range }) =>
        `/businesses/${businessId}/dashboard/series?metric=${metric}&range=${range}`,
      transformResponse: (response: ApiResponse<SeriesResponse>) => response.data,
      providesTags: ['Dashboard'],
    }),
  }),
});

export const {
  useGetNavCountsQuery,
  useGetDashboardSummaryQuery,
  useGetDashboardSeriesQuery,
  useGetMonthToDateQuery,
} = dashboardApi;

/** Seconds a running bill is reused before a screen that opens asks for it again */
export const MONTH_TO_DATE_MAX_AGE = 300;
