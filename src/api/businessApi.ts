/**
 * Business API endpoints
 */
import { baseApi } from './baseApi';
import { imageForm } from './profileApi';
import type {
  Business,
  CreateBusinessInput,
  DeletedBusiness,
  UpdateBusinessInput,
  ApiResponse,
} from '../types';

export const businessApi = baseApi.injectEndpoints({
  endpoints: builder => ({
    getBusinesses: builder.query<Business[], void>({
      query: () => '/businesses',
      transformResponse: (response: ApiResponse<Business[]>) => response.data,
      providesTags: ['Business'],
    }),

    getBusiness: builder.query<Business, string>({
      query: id => `/businesses/${id}`,
      transformResponse: (response: ApiResponse<Business>) => response.data,
      providesTags: (_result, _error, id) => [{ type: 'Business', id }],
    }),

    createBusiness: builder.mutation<Business, CreateBusinessInput>({
      query: data => ({
        url: '/businesses',
        method: 'POST',
        body: data,
      }),
      transformResponse: (response: ApiResponse<Business>) => response.data,
      invalidatesTags: ['Business', 'AuditLog'],
    }),

    updateBusiness: builder.mutation<Business, { businessId: string; data: UpdateBusinessInput }>({
      query: ({ businessId, data }) => ({
        url: `/businesses/${businessId}`,
        method: 'PATCH',
        body: data,
      }),
      transformResponse: (response: ApiResponse<Business>) => response.data,
      invalidatesTags: (_result, _error, { businessId, data }) => [
        { type: 'Business', id: businessId },
        'Business',
        'AuditLog',
        'YearClose',
        // Drafts show and print the business's SAC
        ...(data.settings?.sacCode ? (['Bill'] as const) : []),
      ],
    }),

    /** `null` removes the logo */
    changeBusinessLogo: builder.mutation<Business, { businessId: string; image: File | null }>({
      query: ({ businessId, image }) => ({
        url: `/businesses/${businessId}/logo`,
        method: image ? 'PUT' : 'DELETE',
        body: image ? imageForm(image) : undefined,
      }),
      transformResponse: (response: ApiResponse<Business>) => response.data,
      invalidatesTags: ['Business', 'AuditLog'],
    }),

    /** Hidden at once; its owner can restore it for 30 days, then the server erases it */
    deleteBusiness: builder.mutation<void, string>({
      query: businessId => ({ url: `/businesses/${businessId}`, method: 'DELETE' }),
      invalidatesTags: ['Business', 'AuditLog'],
    }),

    getDeletedBusinesses: builder.query<DeletedBusiness[], void>({
      query: () => '/businesses/deleted',
      transformResponse: (response: ApiResponse<DeletedBusiness[]>) => response.data,
      providesTags: ['Business'],
    }),

    restoreBusiness: builder.mutation<Business, string>({
      query: businessId => ({ url: `/businesses/${businessId}/restore`, method: 'POST' }),
      transformResponse: (response: ApiResponse<Business>) => response.data,
      invalidatesTags: ['Business', 'AuditLog'],
    }),
  }),
});

export const {
  useGetBusinessesQuery,
  useGetBusinessQuery,
  useCreateBusinessMutation,
  useUpdateBusinessMutation,
  useChangeBusinessLogoMutation,
  useDeleteBusinessMutation,
  useGetDeletedBusinessesQuery,
  useRestoreBusinessMutation,
} = businessApi;
