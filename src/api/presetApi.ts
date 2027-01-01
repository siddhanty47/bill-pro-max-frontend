/**
 * Inventory Preset API endpoints
 */
import { baseApi } from './baseApi';
import type {
  PresetSummary,
  InventoryPreset,
  ImportPresetResult,
  StarterGroup,
  StarterItemsInput,
  CreatePresetInput,
  ApiResponse,
} from '../types';

export const presetApi = baseApi.injectEndpoints({
  endpoints: builder => ({
    getPresets: builder.query<PresetSummary[], string>({
      query: businessId => `/businesses/${businessId}/presets`,
      transformResponse: (response: ApiResponse<PresetSummary[]>) => response.data,
      providesTags: ['Preset'],
    }),

    getPresetById: builder.query<InventoryPreset, { businessId: string; presetId: string }>({
      query: ({ businessId, presetId }) => `/businesses/${businessId}/presets/${presetId}`,
      transformResponse: (response: ApiResponse<InventoryPreset>) => response.data,
      providesTags: (_result, _error, { presetId }) => [{ type: 'Preset', id: presetId }],
    }),

    importPreset: builder.mutation<ImportPresetResult, { businessId: string; presetId: string }>({
      query: ({ businessId, presetId }) => ({
        url: `/businesses/${businessId}/inventory/import-preset`,
        method: 'POST',
        body: { presetId },
      }),
      transformResponse: (response: ApiResponse<ImportPresetResult>) => response.data,
      invalidatesTags: ['Inventory', 'SearchIndex', 'Dashboard'],
    }),

    /** Ready item lists for a new business */
    getStarterGroups: builder.query<StarterGroup[], void>({
      query: () => '/presets/starter',
      transformResponse: (response: ApiResponse<StarterGroup[]>) => response.data,
    }),

    addStarterItems: builder.mutation<
      ImportPresetResult,
      { businessId: string; input: StarterItemsInput }
    >({
      query: ({ businessId, input }) => ({
        url: `/businesses/${businessId}/inventory/starter-items`,
        method: 'POST',
        body: input,
      }),
      transformResponse: (response: ApiResponse<ImportPresetResult>) => response.data,
      invalidatesTags: ['Inventory', 'SearchIndex', 'Dashboard', 'AuditLog'],
    }),

    createPreset: builder.mutation<
      InventoryPreset,
      { businessId: string; data: CreatePresetInput }
    >({
      query: ({ businessId, data }) => ({
        url: `/businesses/${businessId}/presets`,
        method: 'POST',
        body: data,
      }),
      transformResponse: (response: ApiResponse<InventoryPreset>) => response.data,
      invalidatesTags: ['Preset'],
    }),

    setPresetVisibility: builder.mutation<
      InventoryPreset,
      { businessId: string; presetId: string; isPublic: boolean }
    >({
      query: ({ businessId, presetId, isPublic }) => ({
        url: `/businesses/${businessId}/presets/${presetId}`,
        method: 'PATCH',
        body: { isPublic },
      }),
      transformResponse: (response: ApiResponse<InventoryPreset>) => response.data,
      invalidatesTags: ['Preset'],
    }),
  }),
});

export const {
  useGetPresetsQuery,
  useGetPresetByIdQuery,
  useLazyGetPresetByIdQuery,
  useImportPresetMutation,
  useGetStarterGroupsQuery,
  useAddStarterItemsMutation,
  useCreatePresetMutation,
  useSetPresetVisibilityMutation,
} = presetApi;
