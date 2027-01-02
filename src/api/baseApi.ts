/**
 * Base API configuration with RTK Query
 */
import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import type { BaseQueryFn, FetchArgs, FetchBaseQueryError } from '@reduxjs/toolkit/query';
import type { RootState } from '../store';
import { supabase } from '../lib/supabase';

/**
 * Base query with auth header injection.
 * Checks Supabase for a fresh token before each request.
 */
export const API_BASE_URL: string = import.meta.env.VITE_API_URL || '/api/v1';

/** A fresh Supabase token (handles auto-refresh), else the one in Redux. */
export async function authToken(getState: () => unknown): Promise<string | null> {
  let token = (getState() as RootState).auth.token;
  try {
    const { data } = await supabase.auth.getSession();
    if (data.session?.access_token) {
      token = data.session.access_token;
    }
  } catch {
    // Fall back to Redux token
  }
  return token ?? null;
}

const baseQuery = fetchBaseQuery({
  baseUrl: API_BASE_URL,
  prepareHeaders: async (headers, { getState }) => {
    const token = await authToken(getState);
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    return headers;
  },
});

/**
 * Base query with logout on 401
 */
const baseQueryWithReauth: BaseQueryFn<string | FetchArgs, unknown, FetchBaseQueryError> = async (
  args,
  api,
  extraOptions
) => {
  const result = await baseQuery(args, api, extraOptions);

  if (result.error && result.error.status === 401) {
    api.dispatch({ type: 'auth/logout' });
  }

  return result;
};

/** Every RTK Query cache tag the app uses. */
export const TAG_TYPES = [
  'Business',
  'Party',
  'Inventory',
  'Challan',
  'Bill',
  'BillNote',
  'NotBilled',
  'Quotation',
  'Payment',
  'Deposit',
  'Purchase',
  'Agreement',
  'Member',
  'Invitation',
  'Notification',
  'Employee',
  'Attendance',
  'ShareLink',
  'Preset',
  'AuditLog',
  'Assistant',
  'AssistantJob',
  'AssistantRun',
  'AssistantFeedback',
  'SearchIndex',
  'Dashboard',
  'YearClose',
  'ReportRun',
  'Account',
  'PayPolicy',
  'Holiday',
  'SiteClosure',
  'AttendanceRequest',
  'Setup',
  'Import',
  'SetupFile',
  'SetupStock',
] as const;

export type TagType = (typeof TAG_TYPES)[number];

/**
 * Base API - all other APIs will inject endpoints into this
 */
export const baseApi = createApi({
  reducerPath: 'api',
  baseQuery: baseQueryWithReauth,
  tagTypes: TAG_TYPES,
  endpoints: () => ({}),
});

/**
 * Extract error message from API error
 */
export function getErrorMessage(error: unknown): string {
  if (error && typeof error === 'object') {
    if ('data' in error) {
      const data = error.data as { error?: { message?: string }; message?: string };
      return data?.error?.message || data?.message || 'An error occurred';
    }
    if ('error' in error && typeof error.error === 'string') {
      return error.error;
    }
    if ('message' in error && typeof error.message === 'string') {
      return error.message;
    }
  }
  return 'An unexpected error occurred';
}
