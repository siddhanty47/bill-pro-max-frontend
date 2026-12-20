/**
 * Purchases from suppliers. A save moves stock, the supplier's account and the dashboard, so
 * every mutation refreshes all three (and payments, for "paid now").
 */
import { baseApi } from './baseApi';
import { listParams, toPagedList } from './listPage';
import type {
  ApiResponse,
  CreatePurchaseInput,
  PagedList,
  PaginatedResponse,
  Purchase,
  PurchasePageArgs,
  UpdatePurchaseInput,
} from '../types';

const base = (businessId: string): string => `/businesses/${businessId}/purchases`;

const CHANGED = [
  'Purchase',
  'Payment',
  'Party',
  'Bill', // outstanding by party and site
  'Inventory',
  'Dashboard',
  'AuditLog',
] as const;

export const purchaseApi = baseApi.injectEndpoints({
  endpoints: builder => ({
    /** One page, newest bill first; `totalCost` covers every match */
    getPurchasesPage: builder.query<PagedList<Purchase> & { totalCost: number }, PurchasePageArgs>({
      query: ({ businessId, ...params }) => ({ url: base(businessId), params: listParams(params) }),
      transformResponse: (response: PaginatedResponse<Purchase> & { totalCost: number }) => ({
        ...toPagedList(response),
        totalCost: response.totalCost,
      }),
      providesTags: ['Purchase'],
    }),

    getPurchase: builder.query<Purchase, { businessId: string; purchaseId: string }>({
      query: ({ businessId, purchaseId }) => `${base(businessId)}/${purchaseId}`,
      transformResponse: (response: ApiResponse<Purchase>) => response.data,
      providesTags: ['Purchase'],
    }),

    createPurchase: builder.mutation<Purchase, { businessId: string; data: CreatePurchaseInput }>({
      query: ({ businessId, data }) => ({ url: base(businessId), method: 'POST', body: data }),
      transformResponse: (response: ApiResponse<Purchase>) => response.data,
      invalidatesTags: [...CHANGED],
    }),

    updatePurchase: builder.mutation<
      Purchase,
      { businessId: string; purchaseId: string; data: UpdatePurchaseInput }
    >({
      query: ({ businessId, purchaseId, data }) => ({
        url: `${base(businessId)}/${purchaseId}`,
        method: 'PATCH',
        body: data,
      }),
      transformResponse: (response: ApiResponse<Purchase>) => response.data,
      invalidatesTags: [...CHANGED],
    }),

    deletePurchase: builder.mutation<void, { businessId: string; purchaseId: string }>({
      query: ({ businessId, purchaseId }) => ({
        url: `${base(businessId)}/${purchaseId}`,
        method: 'DELETE',
      }),
      transformResponse: () => undefined,
      invalidatesTags: [...CHANGED],
    }),
  }),
});

export const {
  useGetPurchasesPageQuery,
  useLazyGetPurchasesPageQuery,
  useGetPurchaseQuery,
  useCreatePurchaseMutation,
  useUpdatePurchaseMutation,
  useDeletePurchaseMutation,
} = purchaseApi;
