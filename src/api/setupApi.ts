/** First steps of the signed-in person in a business (backend `docs/features/onboarding.md`). */
import { baseApi } from './baseApi';
import type { ApiResponse, Setup, UpdateSetupInput } from '../types';

const setup = (response: ApiResponse<Setup>) => response.data;

export const setupApi = baseApi.injectEndpoints({
  endpoints: builder => ({
    getSetup: builder.query<Setup, string>({
      query: businessId => `/businesses/${businessId}/setup`,
      transformResponse: setup,
      // Steps are worked out from these records, so any change to one may tick a step
      providesTags: ['Setup', 'Inventory', 'Party', 'Agreement', 'Challan', 'Bill', 'Payment'],
    }),

    updateSetup: builder.mutation<Setup, { businessId: string; input: UpdateSetupInput }>({
      query: ({ businessId, input }) => ({
        url: `/businesses/${businessId}/setup`,
        method: 'PATCH',
        body: input,
      }),
      transformResponse: setup,
      // The answer is the new state: the screen changes without asking again
      async onQueryStarted({ businessId }, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(setupApi.util.upsertQueryData('getSetup', businessId, data));
        } catch {
          // The caller shows the error
        }
      },
      invalidatesTags: ['AuditLog'],
    }),
  }),
});

export const { useGetSetupQuery, useUpdateSetupMutation } = setupApi;
