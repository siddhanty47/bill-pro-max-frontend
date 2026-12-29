import { useContext, useEffect, useRef } from 'react';
import { useSelector } from 'react-redux';
import {
  assistantApi,
  useGetAssistantRunQuery,
  useUndoAssistantRunMutation,
} from '../../../api/assistantApi';
import { useSocket } from '../../../context/socketContext';
import type { RootState } from '../../../store';
import type { AssistantRunEvent } from '../../../types';
import { ChatContext } from '../assistantChatContext';
import { JOB_POLL_MS } from './jobKinds';

/**
 * A change the assistant made, live: refetched on each `assistant:run` event and polled while it
 * runs. What it saved is refreshed once it finishes in view, and after an undo.
 */
export function useAssistantRun(runId: string) {
  const businessId = useSelector((s: RootState) => s.auth.currentBusinessId);
  const { socket } = useSocket();
  const refresh = useContext(ChatContext)?.refresh;
  const [undoRun, undo] = useUndoAssistantRunMutation();

  const skip = !businessId;
  const args = { businessId: businessId ?? '', runId };
  // The cached run decides polling: poll until it is done (an event may be missed)
  const cached = assistantApi.endpoints.getAssistantRun.useQueryState(args, { skip });
  const {
    currentData: run,
    error,
    refetch,
  } = useGetAssistantRunQuery(args, {
    skip,
    pollingInterval: cached.currentData?.state === 'running' ? JOB_POLL_MS : 0,
  });

  useEffect(() => {
    if (!socket || skip) return;
    const onRun = (e: AssistantRunEvent) => {
      if (e.runId === runId) void refetch();
    };
    socket.on('assistant:run', onRun);
    return () => {
      socket.off('assistant:run', onRun);
    };
  }, [socket, skip, runId, refetch]);

  const sawRunning = useRef(false);
  useEffect(() => {
    if (run?.state === 'running') sawRunning.current = true;
    else if (run && sawRunning.current) {
      sawRunning.current = false;
      if (run.invalidate.length) refresh?.(run.invalidate);
    }
  }, [run, refresh]);

  const putBack = async () => {
    const view = await undoRun(args).unwrap();
    refresh?.(view.invalidate);
  };

  return { run, error, refetch, putBack, undoing: undo.isLoading, undoError: undo.error };
}
