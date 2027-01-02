/** The website's guides for the Learn page: title, brief and address (backend `kb/learn.ts`). */
import { baseApi } from './baseApi';
import type { ApiResponse, HelpIndex } from '../types';

export const helpApi = baseApi.injectEndpoints({
  endpoints: builder => ({
    getHelpIndex: builder.query<HelpIndex, void>({
      query: () => '/help',
      transformResponse: (r: ApiResponse<HelpIndex>) => r.data,
      // Changes only with a new version of the app
      keepUnusedDataFor: 3600,
    }),
  }),
});

export const { useGetHelpIndexQuery } = helpApi;
