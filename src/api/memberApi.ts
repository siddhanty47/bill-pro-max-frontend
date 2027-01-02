/**
 * @file RTK Query API for business member management.
 */
import { baseApi } from './baseApi';
import type { ApiResponse, BusinessMember, MyMembership } from '../types';

export const memberApi = baseApi.injectEndpoints({
  endpoints: builder => ({
    /** List all members of a business */
    getMembers: builder.query<ApiResponse<BusinessMember[]>, string>({
      query: businessId => `/businesses/${businessId}/members`,
      providesTags: (_result, _error, businessId) => [{ type: 'Member' as const, id: businessId }],
    }),

    /** The caller's role here and the employee their login is linked to */
    getMyMembership: builder.query<ApiResponse<MyMembership>, string>({
      query: businessId => `/businesses/${businessId}/members/me`,
      providesTags: (_result, _error, businessId) => [
        { type: 'Member' as const, id: businessId },
        { type: 'Employee' as const, id: businessId },
      ],
    }),

    /** Update a member's role */
    updateMemberRole: builder.mutation<
      ApiResponse<BusinessMember>,
      { businessId: string; memberId: string; role: string }
    >({
      query: ({ businessId, memberId, role }) => ({
        url: `/businesses/${businessId}/members/${memberId}`,
        method: 'PATCH',
        body: { role },
      }),
      invalidatesTags: (_result, _error, { businessId }) => [
        { type: 'Member' as const, id: businessId },
      ],
    }),

    /** The owner's WhatsApp switch for a member */
    setMemberWhatsApp: builder.mutation<
      ApiResponse<BusinessMember>,
      { businessId: string; memberId: string; allowed: boolean }
    >({
      query: ({ businessId, memberId, allowed }) => ({
        url: `/businesses/${businessId}/members/${memberId}/whatsapp`,
        method: 'PATCH',
        body: { allowed },
      }),
      invalidatesTags: (_result, _error, { businessId }) => [
        { type: 'Member' as const, id: businessId },
        'AuditLog',
      ],
    }),

    /** Remove a member from the business */
    removeMember: builder.mutation<ApiResponse<null>, { businessId: string; memberId: string }>({
      query: ({ businessId, memberId }) => ({
        url: `/businesses/${businessId}/members/${memberId}`,
        method: 'DELETE',
      }),
      invalidatesTags: (_result, _error, { businessId }) => [
        { type: 'Member' as const, id: businessId },
      ],
    }),
  }),
});

export const {
  useGetMembersQuery,
  useGetMyMembershipQuery,
  useUpdateMemberRoleMutation,
  useRemoveMemberMutation,
  useSetMemberWhatsAppMutation,
} = memberApi;
