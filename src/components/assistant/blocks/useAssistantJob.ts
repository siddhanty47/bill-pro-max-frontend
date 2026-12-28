import { useEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { assistantApi, useGetAssistantJobQuery } from '../../../api/assistantApi';
import { baseApi } from '../../../api/baseApi';
import { useSocket } from '../../../context/socketContext';
import type { AppDispatch, RootState } from '../../../store';
import type { AssistantJobEvent, AssistantJobKind } from '../../../types';
import { JOB_POLL_MS, KINDS } from './jobKinds';

/**
 * A live background job: refetched on each `assistant:job` event, polled as a fallback while it
 * runs. Once it finishes, the caches of its kind it made stale are refreshed, once per job.
 * Nothing is read while there is no `jobId`.
 */
export function useAssistantJob(jobId: string | undefined, kind: AssistantJobKind) {
  const businessId = useSelector((s: RootState) => s.auth.currentBusinessId);
  const dispatch = useDispatch<AppDispatch>();
  const { socket } = useSocket();
  const copy = KINDS[kind];

  const skip = !businessId || !jobId;
  const args = { businessId: businessId ?? '', jobId: jobId ?? '' };
  // The cached job decides polling: poll until it is done (an event may be missed)
  const cached = assistantApi.endpoints.getAssistantJob.useQueryState(args, { skip });
  const {
    currentData: job,
    error,
    refetch,
  } = useGetAssistantJobQuery(args, {
    skip,
    pollingInterval: cached.currentData?.status === 'done' ? 0 : JOB_POLL_MS,
  });

  useEffect(() => {
    if (!socket || skip) return;
    const onJob = (e: AssistantJobEvent) => {
      if (e.jobId === jobId) void refetch();
    };
    socket.on('assistant:job', onJob);
    return () => {
      socket.off('assistant:job', onJob);
    };
  }, [socket, skip, jobId, refetch]);

  // Seen running, now done: what it made is new to the rest of the app.
  // Once per job, so the refetch it causes can't loop.
  const sawRunning = useRef<string | null>(null);
  const refreshed = useRef<string | null>(null);
  useEffect(() => {
    if (!job || refreshed.current === job.jobId) return;
    if (job.status === 'running') {
      sawRunning.current = job.jobId;
      return;
    }
    if (sawRunning.current !== job.jobId && !copy.refreshIfFirstSeenDone) return;
    refreshed.current = job.jobId;
    if (copy.invalidate.length) dispatch(baseApi.util.invalidateTags(copy.invalidate));
  }, [job, copy, dispatch]);

  return { job, error, refetch };
}
