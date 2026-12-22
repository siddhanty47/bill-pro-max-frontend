/**
 * Money account endpoints (cash in hand, banks) with running balances.
 * Balances move with every payment, so the list also depends on the 'Payment' tag.
 */
import { baseApi } from './baseApi';
import type { Account, ApiResponse, CreateAccountInput, UpdateAccountInput } from '../types';

export const accountApi = baseApi.injectEndpoints({
  endpoints: builder => ({
    getAccounts: builder.query<Account[], { businessId: string; includeArchived?: boolean }>({
      query: ({ businessId, includeArchived }) =>
        `/businesses/${businessId}/accounts${includeArchived ? '?includeArchived=true' : ''}`,
      transformResponse: (response: ApiResponse<Account[]>) => response.data,
      providesTags: ['Account', 'Payment'],
    }),

    createAccount: builder.mutation<Account, { businessId: string; data: CreateAccountInput }>({
      query: ({ businessId, data }) => ({
        url: `/businesses/${businessId}/accounts`,
        method: 'POST',
        body: data,
      }),
      transformResponse: (response: ApiResponse<Account>) => response.data,
      invalidatesTags: ['Account', 'AuditLog'],
    }),

    updateAccount: builder.mutation<
      Account,
      { businessId: string; accountId: string; data: UpdateAccountInput }
    >({
      query: ({ businessId, accountId, data }) => ({
        url: `/businesses/${businessId}/accounts/${accountId}`,
        method: 'PATCH',
        body: data,
      }),
      transformResponse: (response: ApiResponse<Account>) => response.data,
      invalidatesTags: ['Account', 'AuditLog'],
    }),

    archiveAccount: builder.mutation<Account, { businessId: string; accountId: string }>({
      query: ({ businessId, accountId }) => ({
        url: `/businesses/${businessId}/accounts/${accountId}/archive`,
        method: 'POST',
      }),
      transformResponse: (response: ApiResponse<Account>) => response.data,
      invalidatesTags: ['Account', 'AuditLog'],
    }),
  }),
});

export const {
  useGetAccountsQuery,
  useCreateAccountMutation,
  useUpdateAccountMutation,
  useArchiveAccountMutation,
} = accountApi;
