/**
 * Inventory API endpoints
 */
import { baseApi } from './baseApi';
import { fetchAllPages } from './fetchAllPages';
import type {
  Inventory,
  CreateInventoryInput,
  AdjustQuantityInput,
  InventoryStats,
  ApiResponse,
  StockTimelineRow,
} from '../types';

export const inventoryApi = baseApi.injectEndpoints({
  endpoints: builder => ({
    getInventory: builder.query<Inventory[], string>({
      queryFn: (businessId, _api, _extra, baseQuery) =>
        fetchAllPages<Inventory>(`/businesses/${businessId}/inventory`, baseQuery),
      providesTags: ['Inventory'],
    }),

    getInventoryItem: builder.query<Inventory, { businessId: string; itemId: string }>({
      query: ({ businessId, itemId }) => `/businesses/${businessId}/inventory/${itemId}`,
      transformResponse: (response: ApiResponse<Inventory>) => response.data,
      providesTags: (_result, _error, { itemId }) => [{ type: 'Inventory', id: itemId }],
    }),

    getInventoryStats: builder.query<InventoryStats, string>({
      query: businessId => `/businesses/${businessId}/inventory/stats`,
      transformResponse: (response: ApiResponse<InventoryStats>) => response.data,
    }),

    getOpeningBalances: builder.query<Record<string, number>, string>({
      query: businessId => `/businesses/${businessId}/inventory/opening-balances`,
      transformResponse: (response: ApiResponse<Record<string, number>>) => response.data,
      providesTags: ['Agreement'],
    }),

    /** An item's stock movements, newest first, with yard balance and challan / party / site */
    getInventoryTimeline: builder.query<StockTimelineRow[], { businessId: string; itemId: string }>(
      {
        query: ({ businessId, itemId }) => `/businesses/${businessId}/inventory/${itemId}/timeline`,
        transformResponse: (response: ApiResponse<StockTimelineRow[]>) => response.data,
        // Challan confirms/edits/cancels write the item's history
        providesTags: ['Inventory', 'Challan'],
      }
    ),

    getInventoryCategories: builder.query<string[], string>({
      query: businessId => `/businesses/${businessId}/inventory/categories`,
      transformResponse: (response: ApiResponse<string[]>) => response.data,
    }),

    createInventory: builder.mutation<
      Inventory,
      { businessId: string; data: CreateInventoryInput }
    >({
      query: ({ businessId, data }) => ({
        url: `/businesses/${businessId}/inventory`,
        method: 'POST',
        body: data,
      }),
      transformResponse: (response: ApiResponse<Inventory>) => response.data,
      invalidatesTags: ['Inventory', 'AuditLog', 'SearchIndex', 'Dashboard'],
    }),

    updateInventory: builder.mutation<
      Inventory,
      { businessId: string; itemId: string; data: Partial<CreateInventoryInput> }
    >({
      query: ({ businessId, itemId, data }) => ({
        url: `/businesses/${businessId}/inventory/${itemId}`,
        method: 'PATCH',
        body: data,
      }),
      transformResponse: (response: ApiResponse<Inventory>) => response.data,
      invalidatesTags: (_result, _error, { itemId }) => [
        { type: 'Inventory', id: itemId },
        'Inventory',
        'AuditLog',
        'SearchIndex',
        'Dashboard',
      ],
    }),

    adjustQuantity: builder.mutation<
      Inventory,
      { businessId: string; itemId: string; data: AdjustQuantityInput }
    >({
      query: ({ businessId, itemId, data }) => ({
        url: `/businesses/${businessId}/inventory/${itemId}/adjust-quantity`,
        method: 'POST',
        body: data,
      }),
      transformResponse: (response: ApiResponse<Inventory>) => response.data,
      invalidatesTags: (_result, _error, { itemId }) => [
        { type: 'Inventory', id: itemId },
        'Inventory',
        'AuditLog',
        'Dashboard',
      ],
    }),

    checkInventoryCodeExists: builder.query<boolean, { businessId: string; code: string }>({
      query: ({ businessId, code }) =>
        `/businesses/${businessId}/inventory/check-code?code=${encodeURIComponent(code)}`,
      transformResponse: (response: ApiResponse<{ exists: boolean }>) => response.data.exists,
    }),

    generateInventoryCode: builder.query<string, { businessId: string; name: string }>({
      query: ({ businessId, name }) =>
        `/businesses/${businessId}/inventory/generate-code?name=${encodeURIComponent(name)}`,
      transformResponse: (response: ApiResponse<{ code: string }>) => response.data.code,
    }),

    deleteInventory: builder.mutation<void, { businessId: string; itemId: string }>({
      query: ({ businessId, itemId }) => ({
        url: `/businesses/${businessId}/inventory/${itemId}`,
        method: 'DELETE',
      }),
      invalidatesTags: (_result, _error, { itemId }) => [
        { type: 'Inventory', id: itemId },
        'Inventory',
        'AuditLog',
        'SearchIndex',
        'Dashboard',
      ],
    }),
  }),
});

export const {
  useGetInventoryQuery,
  useGetInventoryItemQuery,
  useGetInventoryStatsQuery,
  useGetOpeningBalancesQuery,
  useGetInventoryTimelineQuery,
  useGetInventoryCategoriesQuery,
  useCreateInventoryMutation,
  useUpdateInventoryMutation,
  useAdjustQuantityMutation,
  useDeleteInventoryMutation,
  useLazyCheckInventoryCodeExistsQuery,
  useLazyGenerateInventoryCodeQuery,
} = inventoryApi;
