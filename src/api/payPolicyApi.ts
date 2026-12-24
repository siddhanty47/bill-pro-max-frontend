/**
 * @file RTK Query API for pay policies (pay rules per kind of employee).
 */
import { baseApi } from './baseApi';
import type { CreatePayPolicyInput, PayPolicy, UpdatePayPolicyInput } from '../types';

type Ids = { businessId: string; id: string };

/** A policy change can move salaries, the employee list and audit history */
const changedTags = [
  { type: 'PayPolicy' as const },
  { type: 'Employee' as const },
  { type: 'Attendance' as const },
  { type: 'Dashboard' as const },
  { type: 'AuditLog' as const },
];

export const payPolicyApi = baseApi.injectEndpoints({
  endpoints: builder => ({
    /** The business's policies (default first) with employee counts */
    getPayPolicies: builder.query<PayPolicy[], { businessId: string; includeArchived?: boolean }>({
      query: ({ businessId, includeArchived }) =>
        `/businesses/${businessId}/pay-policies${includeArchived ? '?includeArchived=true' : ''}`,
      transformResponse: (response: { data: PayPolicy[] }) => response.data,
      providesTags: [{ type: 'PayPolicy' as const }],
    }),

    createPayPolicy: builder.mutation<
      PayPolicy,
      { businessId: string; data: CreatePayPolicyInput }
    >({
      query: ({ businessId, data }) => ({
        url: `/businesses/${businessId}/pay-policies`,
        method: 'POST',
        body: data,
      }),
      transformResponse: (response: { data: PayPolicy }) => response.data,
      invalidatesTags: changedTags,
    }),

    updatePayPolicy: builder.mutation<PayPolicy, Ids & { data: UpdatePayPolicyInput }>({
      query: ({ businessId, id, data }) => ({
        url: `/businesses/${businessId}/pay-policies/${id}`,
        method: 'PATCH',
        body: data,
      }),
      transformResponse: (response: { data: PayPolicy }) => response.data,
      invalidatesTags: changedTags,
    }),

    setDefaultPayPolicy: builder.mutation<PayPolicy, Ids>({
      query: ({ businessId, id }) => ({
        url: `/businesses/${businessId}/pay-policies/${id}/default`,
        method: 'POST',
      }),
      transformResponse: (response: { data: PayPolicy }) => response.data,
      invalidatesTags: [{ type: 'PayPolicy' as const }, { type: 'AuditLog' as const }],
    }),

    archivePayPolicy: builder.mutation<PayPolicy, Ids>({
      query: ({ businessId, id }) => ({
        url: `/businesses/${businessId}/pay-policies/${id}/archive`,
        method: 'POST',
      }),
      transformResponse: (response: { data: PayPolicy }) => response.data,
      invalidatesTags: [{ type: 'PayPolicy' as const }, { type: 'AuditLog' as const }],
    }),

    unarchivePayPolicy: builder.mutation<PayPolicy, Ids>({
      query: ({ businessId, id }) => ({
        url: `/businesses/${businessId}/pay-policies/${id}/unarchive`,
        method: 'POST',
      }),
      transformResponse: (response: { data: PayPolicy }) => response.data,
      invalidatesTags: [{ type: 'PayPolicy' as const }, { type: 'AuditLog' as const }],
    }),
  }),
});

export const {
  useGetPayPoliciesQuery,
  useCreatePayPolicyMutation,
  useUpdatePayPolicyMutation,
  useSetDefaultPayPolicyMutation,
  useArchivePayPolicyMutation,
  useUnarchivePayPolicyMutation,
} = payPolicyApi;
