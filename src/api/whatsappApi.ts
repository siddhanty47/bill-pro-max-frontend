/**
 * @file RTK Query API for BillProMax on WhatsApp: the signed-in user's own number, and the alerts
 * they get from one business.
 */
import { baseApi } from './baseApi';
import type { AlertSettings, AlertSettingsInput, ApiResponse, WhatsAppStatus } from '../types';

const status = (response: ApiResponse<WhatsAppStatus>) => response.data;
const settings = (response: ApiResponse<AlertSettings>) => response.data;

export const whatsappApi = baseApi.injectEndpoints({
  endpoints: builder => ({
    getWhatsApp: builder.query<WhatsAppStatus, void>({
      query: () => '/whatsapp',
      transformResponse: status,
      providesTags: ['WhatsApp'],
    }),

    /** A link that opens WhatsApp with the code to send */
    connectWhatsApp: builder.mutation<{ url: string; expiresAt: string }, string>({
      query: phone => ({ url: '/whatsapp/connect', method: 'POST', body: { phone } }),
      transformResponse: (r: ApiResponse<{ url: string; expiresAt: string }>) => r.data,
      invalidatesTags: ['WhatsApp'],
    }),

    /** "Is this you?", when WhatsApp hides the number the code came from */
    confirmWhatsApp: builder.mutation<WhatsAppStatus, boolean>({
      query: approve => ({ url: '/whatsapp/confirm', method: 'POST', body: { approve } }),
      transformResponse: status,
      invalidatesTags: ['WhatsApp', 'AlertSettings'],
    }),

    disconnectWhatsApp: builder.mutation<WhatsAppStatus, void>({
      query: () => ({ url: '/whatsapp', method: 'DELETE' }),
      transformResponse: status,
      invalidatesTags: ['WhatsApp'],
    }),

    getAlertSettings: builder.query<AlertSettings, string>({
      query: businessId => `/businesses/${businessId}/alert-settings`,
      transformResponse: settings,
      providesTags: ['AlertSettings'],
    }),

    /** Shown at once, and taken back when the server refuses */
    updateAlertSettings: builder.mutation<
      AlertSettings,
      { businessId: string; change: AlertSettingsInput }
    >({
      query: ({ businessId, change }) => ({
        url: `/businesses/${businessId}/alert-settings`,
        method: 'PATCH',
        body: change,
      }),
      transformResponse: settings,
      onQueryStarted: async ({ businessId, change }, { dispatch, queryFulfilled }) => {
        const patch = dispatch(
          whatsappApi.util.updateQueryData('getAlertSettings', businessId, draft => {
            for (const row of draft.rows) row.timing = change.timings?.[row.id] ?? row.timing;
            if (change.quietHours !== undefined) draft.quietHours = change.quietHours;
            if (change.paused !== undefined) draft.paused = change.paused;
          })
        );
        queryFulfilled.catch(patch.undo);
      },
      invalidatesTags: ['AlertSettings'],
    }),
  }),
});

export const {
  useGetWhatsAppQuery,
  useConnectWhatsAppMutation,
  useConfirmWhatsAppMutation,
  useDisconnectWhatsAppMutation,
  useGetAlertSettingsQuery,
  useUpdateAlertSettingsMutation,
} = whatsappApi;
