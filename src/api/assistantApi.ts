/**
 * AI Assistant API endpoints
 * Backend route: routes/v1/assistant.ts (POST /chat, POST /confirm, POST /action, POST /stop, GET /conversations[...])
 * Live token streaming arrives over WebSocket; these endpoints carry the
 * authoritative final result + conversation history.
 */
import { baseApi } from './baseApi';
import { postWithProgress } from './postWithProgress';
import type {
  ApiResponse,
  AssistantConfirmOverrides,
  AssistantRunResult,
  AssistantRunView,
  AssistantConversation,
  AssistantConversationSummary,
  AssistantFeedbackInput,
  AssistantFeedbackList,
  AssistantJob,
  AssistantRating,
  AssistantScanRowEdit,
  AssistantPageContext,
  AssistantTranscription,
} from '../types';
import { assistantDebugHeaders, logAssistantTrace } from '../utils/assistantDebug';

/** A run result, printing its debug trace to the console when the backend sent one. */
const traced = (response: ApiResponse<AssistantRunResult>): AssistantRunResult => {
  logAssistantTrace(response.data);
  return response.data;
};

/** This app shows `run` blocks and waits for background runs (backend `assistantClientSchema`). */
const CLIENT = 2;

export const assistantApi = baseApi.injectEndpoints({
  endpoints: builder => ({
    sendAssistantMessage: builder.mutation<
      AssistantRunResult,
      {
        businessId: string;
        message: string;
        conversationId?: string;
        images?: File[];
        turnId?: string;
        pageContext?: AssistantPageContext;
        /** The question (`confirm.run.runId`) this message answers in the user's own words. */
        answers?: string;
        /** With images: called as the photos go up (0–1), for the upload bar. */
        onUploadProgress?: (fraction: number) => void;
      }
    >({
      // multipart/form-data so optional image attachments ride along with the text.
      async queryFn(args, api, _extra, baseQuery) {
        const { businessId, message, conversationId, images, turnId, pageContext, answers } = args;
        const form = new FormData();
        form.append('message', message);
        form.append('client', String(CLIENT));
        if (conversationId) form.append('conversationId', conversationId);
        if (answers) form.append('answers', answers);
        if (turnId) form.append('turnId', turnId);
        if (pageContext) form.append('pageContext', JSON.stringify(pageContext));
        (images || []).forEach(file => form.append('images', file));
        const url = `/businesses/${businessId}/assistant/chat`;
        const headers = assistantDebugHeaders();
        // fetch can't report upload progress; only photo uploads need it
        const result =
          images?.length && args.onUploadProgress
            ? await postWithProgress<ApiResponse<AssistantRunResult>>(
                { url, body: form, headers, onUploadProgress: args.onUploadProgress },
                api
              )
            : await baseQuery({ url, method: 'POST', body: form, headers });
        if (result.error) return { error: result.error };
        return { data: traced(result.data as ApiResponse<AssistantRunResult>) };
      },
      invalidatesTags: ['Assistant'],
    }),

    transcribeAssistantAudio: builder.mutation<
      AssistantTranscription,
      { businessId: string; audio: Blob; filename?: string }
    >({
      query: ({ businessId, audio, filename }) => {
        const form = new FormData();
        form.append('audio', audio, filename || 'voice.webm');
        return {
          url: `/businesses/${businessId}/assistant/transcribe`,
          method: 'POST',
          body: form,
        };
      },
      transformResponse: (response: ApiResponse<AssistantTranscription>) => response.data,
    }),

    confirmAssistantAction: builder.mutation<
      AssistantRunResult,
      {
        businessId: string;
        conversationId: string;
        approve: boolean;
        overrides?: AssistantConfirmOverrides;
        /** Why an issued bill may be touched; one for every record of the question */
        reason?: string;
        /** The question on screen; refused if the chat has moved on (another device) */
        runId?: string;
        turnId?: string;
      }
    >({
      query: ({ businessId, ...body }) => ({
        url: `/businesses/${businessId}/assistant/confirm`,
        method: 'POST',
        body: { ...body, client: CLIENT },
        headers: assistantDebugHeaders(),
      }),
      transformResponse: traced,
      invalidatesTags: ['Assistant'],
    }),

    runAssistantAction: builder.mutation<
      AssistantRunResult,
      {
        businessId: string;
        conversationId: string;
        tool: string;
        input: Record<string, unknown>;
        turnId?: string;
      }
    >({
      query: ({ businessId, ...body }) => ({
        url: `/businesses/${businessId}/assistant/action`,
        method: 'POST',
        body: { ...body, client: CLIENT },
        headers: assistantDebugHeaders(),
      }),
      transformResponse: traced,
      invalidatesTags: ['Assistant'],
    }),

    /** Stop the caller's turn or background change: the record in progress is finished, no more begun. */
    stopAssistant: builder.mutation<
      { stopping: boolean },
      { businessId: string; conversationId?: string; turnId?: string }
    >({
      query: ({ businessId, ...body }) => ({
        url: `/businesses/${businessId}/assistant/stop`,
        method: 'POST',
        body,
      }),
      transformResponse: (response: ApiResponse<{ stopping: boolean }>) => response.data,
    }),

    /** Rate an answer. The open chat keeps the rating itself, so nothing is refetched. */
    rateAssistantAnswer: builder.mutation<void, AssistantFeedbackInput & { businessId: string }>({
      query: ({ businessId, ...body }) => ({
        url: `/businesses/${businessId}/assistant/feedback`,
        method: 'POST',
        body,
      }),
      transformResponse: () => undefined,
      invalidatesTags: ['AssistantFeedback'],
    }),

    /** Feedback of every business (backend routes/v1/assistantFeedback.ts, platform admins only). */
    listAssistantFeedback: builder.query<
      AssistantFeedbackList,
      { rating?: AssistantRating; page: number; limit: number }
    >({
      query: params => ({ url: '/assistant-feedback', params }),
      transformResponse: (response: ApiResponse<AssistantFeedbackList>) => response.data,
      providesTags: ['AssistantFeedback'],
    }),

    listAssistantConversations: builder.query<AssistantConversationSummary[], string>({
      query: businessId => `/businesses/${businessId}/assistant/conversations`,
      transformResponse: (response: ApiResponse<AssistantConversationSummary[]>) => response.data,
      providesTags: ['Assistant'],
    }),

    getAssistantConversation: builder.query<
      AssistantConversation,
      { businessId: string; conversationId: string }
    >({
      query: ({ businessId, conversationId }) =>
        `/businesses/${businessId}/assistant/conversations/${conversationId}`,
      transformResponse: (response: ApiResponse<AssistantConversation>) => response.data,
      providesTags: (_r, _e, { conversationId }) => [{ type: 'Assistant', id: conversationId }],
    }),

    /** What a change did, record by record. */
    getAssistantRun: builder.query<AssistantRunView, { businessId: string; runId: string }>({
      query: ({ businessId, runId }) => `/businesses/${businessId}/assistant/runs/${runId}`,
      transformResponse: (response: ApiResponse<AssistantRunView>) => response.data,
      providesTags: (_r, _e, { runId }) => [{ type: 'AssistantRun', id: runId }],
    }),

    /** Put a change back; returns the run (written into its cache). */
    undoAssistantRun: builder.mutation<AssistantRunView, { businessId: string; runId: string }>({
      query: ({ businessId, runId }) => ({
        url: `/businesses/${businessId}/assistant/runs/${runId}/undo`,
        method: 'POST',
        body: {},
      }),
      transformResponse: (response: ApiResponse<AssistantRunView>) => response.data,
      async onQueryStarted({ businessId, runId }, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(
            assistantApi.util.upsertQueryData('getAssistantRun', { businessId, runId }, data)
          );
        } catch {
          // The caller shows the error; the cached run stays as it was
        }
      },
    }),

    /** A background job the user started from the chat (progress + results). */
    getAssistantJob: builder.query<AssistantJob, { businessId: string; jobId: string }>({
      query: ({ businessId, jobId }) => `/businesses/${businessId}/assistant/jobs/${jobId}`,
      transformResponse: (response: ApiResponse<AssistantJob>) => response.data,
      providesTags: (_r, _e, { jobId }) => [{ type: 'AssistantJob', id: jobId }],
    }),

    /**
     * A scanned photo as an object URL (a string, so no Blob enters the store). Kept a few
     * minutes after the last reader goes; the browser frees it on reload.
     */
    getAssistantJobPhoto: builder.query<string, { businessId: string; jobId: string; key: string }>(
      {
        async queryFn({ businessId, jobId, key }, _api, _extra, baseQuery) {
          const result = await baseQuery({
            url: `/businesses/${businessId}/assistant/jobs/${jobId}/photos/${key}`,
            responseHandler: response => (response.ok ? response.blob() : response.json()),
          });
          if (result.error) return { error: result.error };
          return { data: URL.createObjectURL(result.data as Blob) };
        },
        keepUnusedDataFor: 300,
      }
    ),

    /** Edit one scanned challan row; returns the scan job (written into its cache). */
    editAssistantScanRow: builder.mutation<
      AssistantJob,
      { businessId: string; jobId: string; key: string; edit: AssistantScanRowEdit }
    >({
      query: ({ businessId, jobId, key, edit }) => ({
        url: `/businesses/${businessId}/assistant/jobs/${jobId}/items/${key}`,
        method: 'PATCH',
        body: edit,
      }),
      transformResponse: (response: ApiResponse<AssistantJob>) => response.data,
      async onQueryStarted({ businessId, jobId }, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(
            assistantApi.util.upsertQueryData('getAssistantJob', { businessId, jobId }, data)
          );
        } catch {
          // The caller shows the error; the cached job stays as it was
        }
      },
    }),

    /** Create the picked scanned rows in the background; returns the new create job. */
    createChallansFromScan: builder.mutation<
      AssistantJob,
      { businessId: string; jobId: string; keys: string[] }
    >({
      query: ({ businessId, jobId, keys }) => ({
        url: `/businesses/${businessId}/assistant/jobs/${jobId}/create`,
        method: 'POST',
        body: { keys },
      }),
      transformResponse: (response: ApiResponse<AssistantJob>) => response.data,
      invalidatesTags: (_r, _e, { jobId }) => [{ type: 'AssistantJob', id: jobId }],
    }),
  }),
});

export const {
  useSendAssistantMessageMutation,
  useTranscribeAssistantAudioMutation,
  useConfirmAssistantActionMutation,
  useRunAssistantActionMutation,
  useStopAssistantMutation,
  useRateAssistantAnswerMutation,
  useListAssistantFeedbackQuery,
  useListAssistantConversationsQuery,
  useGetAssistantConversationQuery,
  useLazyGetAssistantConversationQuery,
  useGetAssistantRunQuery,
  useUndoAssistantRunMutation,
  useGetAssistantJobQuery,
  useGetAssistantJobPhotoQuery,
  useEditAssistantScanRowMutation,
  useCreateChallansFromScanMutation,
} = assistantApi;
