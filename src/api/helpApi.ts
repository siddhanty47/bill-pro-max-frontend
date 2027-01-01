/** Help topics for the Learn page: the same text the assistant answers from (backend `kb/learn.ts`). */
import { baseApi } from './baseApi';
import type { ApiResponse, HelpIndex, HelpTopic } from '../types';

export const helpApi = baseApi.injectEndpoints({
  endpoints: builder => ({
    getHelpIndex: builder.query<HelpIndex, void>({
      query: () => '/help',
      transformResponse: (r: ApiResponse<HelpIndex>) => r.data,
      // Changes only with a new version of the app
      keepUnusedDataFor: 3600,
    }),
    getHelpTopic: builder.query<HelpTopic, string>({
      query: id => `/help/${id.split('/').map(encodeURIComponent).join('/')}`,
      transformResponse: (r: ApiResponse<HelpTopic>) => r.data,
      keepUnusedDataFor: 3600,
    }),
  }),
});

export const { useGetHelpIndexQuery, useGetHelpTopicQuery } = helpApi;
