/** Setup with the assistant: papers, challans, agreements, "tell me" (backend `docs/features/import.md`). */
import { baseApi } from './baseApi';
import type {
  ApiResponse,
  ImportKind,
  SaveSetupStockInput,
  SetupAgreementDraft,
  SetupChallans,
  SetupFile,
  SetupList,
  SetupSaid,
  SetupSayInput,
  SetupStockChallan,
  SetupStockProgress,
} from '../types';

const dataOf = <T>(response: ApiResponse<T>) => response.data;
const url = (businessId: string, path: string) => `/businesses/${businessId}/setup${path}`;

export const setupTalkApi = baseApi.injectEndpoints({
  endpoints: builder => ({
    getSetupFiles: builder.query<SetupFile[], string>({
      query: businessId => url(businessId, '/files'),
      transformResponse: dataOf<SetupFile[]>,
      providesTags: ['SetupFile'],
    }),

    addSetupFile: builder.mutation<SetupFile, { businessId: string; file: File }>({
      query: ({ businessId, file }) => {
        const body = new FormData();
        body.append('file', file);
        return { url: url(businessId, '/files'), method: 'POST', body };
      },
      transformResponse: dataOf<SetupFile>,
      // Many are sent at once: each joins the list without asking for the whole list again
      async onQueryStarted({ businessId }, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(
            setupTalkApi.util.updateQueryData('getSetupFiles', businessId, list => {
              if (!list.some(f => f.id === data.id)) list.push(data);
            })
          );
        } catch {
          // The caller shows the error
        }
      },
    }),

    removeSetupFile: builder.mutation<void, { businessId: string; fileId: string }>({
      query: ({ businessId, fileId }) => ({
        url: url(businessId, `/files/${fileId}`),
        method: 'DELETE',
      }),
      invalidatesTags: ['SetupFile'],
    }),

    /** Starts reading what is not read yet; failed files are tried again */
    readSetupFiles: builder.mutation<SetupFile[], string>({
      query: businessId => ({ url: url(businessId, '/files/read'), method: 'POST' }),
      transformResponse: dataOf<SetupFile[]>,
      async onQueryStarted(businessId, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(setupTalkApi.util.upsertQueryData('getSetupFiles', businessId, data));
        } catch {
          // The caller shows the error
        }
      },
    }),

    /** A kept photo or PDF as an address for an image; released when nobody shows it */
    getSetupPage: builder.query<string, { businessId: string; fileId: string }>({
      query: ({ businessId, fileId }) => ({
        url: url(businessId, `/files/${fileId}/page`),
        responseHandler: async response =>
          response.ok ? URL.createObjectURL(await response.blob()) : response.json(),
      }),
      async onCacheEntryAdded(_arg, { cacheDataLoaded, cacheEntryRemoved }) {
        try {
          const { data } = await cacheDataLoaded;
          await cacheEntryRemoved;
          URL.revokeObjectURL(data);
        } catch {
          // Never loaded
        }
      },
    }),

    getSetupList: builder.query<SetupList, { businessId: string; kind: ImportKind }>({
      query: ({ businessId, kind }) => url(businessId, `/lists/${kind}`),
      transformResponse: dataOf<SetupList>,
      keepUnusedDataFor: 0,
    }),

    getSetupChallans: builder.query<SetupChallans, string>({
      query: businessId => url(businessId, '/challans'),
      transformResponse: dataOf<SetupChallans>,
      // Names are matched against the items and parties saved
      providesTags: ['SetupFile', 'Inventory', 'Party'],
      keepUnusedDataFor: 0,
    }),

    draftSetupAgreements: builder.mutation<
      SetupAgreementDraft,
      { businessId: string; challans: SetupStockChallan[] }
    >({
      query: ({ businessId, challans }) => ({
        url: url(businessId, '/agreements/draft'),
        method: 'POST',
        body: { challans },
      }),
      transformResponse: dataOf<SetupAgreementDraft>,
    }),

    saveSetupStock: builder.mutation<
      SetupStockProgress,
      { businessId: string; input: SaveSetupStockInput }
    >({
      query: ({ businessId, input }) => ({
        url: url(businessId, '/stock'),
        method: 'POST',
        body: input,
      }),
      transformResponse: dataOf<SetupStockProgress>,
      invalidatesTags: ['SetupStock'],
    }),

    getSetupStock: builder.query<SetupStockProgress | null, string>({
      query: businessId => url(businessId, '/stock'),
      transformResponse: dataOf<SetupStockProgress | null>,
      providesTags: ['SetupStock'],
      keepUnusedDataFor: 0,
    }),

    saySetup: builder.mutation<SetupSaid, SetupSayInput>({
      query: body => ({ url: '/setup-talk/say', method: 'POST', body }),
      transformResponse: dataOf<SetupSaid>,
    }),

    transcribeSetup: builder.mutation<{ text: string }, Blob>({
      query: audio => {
        const body = new FormData();
        body.append('audio', audio, 'voice.webm');
        return { url: '/setup-talk/transcribe', method: 'POST', body };
      },
      transformResponse: dataOf<{ text: string }>,
    }),
  }),
});

export const {
  useGetSetupFilesQuery,
  useAddSetupFileMutation,
  useRemoveSetupFileMutation,
  useReadSetupFilesMutation,
  useGetSetupPageQuery,
  useLazyGetSetupListQuery,
  useGetSetupChallansQuery,
  useDraftSetupAgreementsMutation,
  useSaveSetupStockMutation,
  useGetSetupStockQuery,
  useSaySetupMutation,
  useTranscribeSetupMutation,
} = setupTalkApi;
