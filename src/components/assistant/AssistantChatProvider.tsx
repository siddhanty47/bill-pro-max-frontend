/**
 * @file AssistantChatProvider
 * @description The assistant chat's state and actions, shared by every view of the chat
 * (the classic side panel, and AI mode's center stage), so switching views keeps the
 * conversation. Sends messages to the backend agent loop; a turn is added once from the
 * HTTP result (render-once), and socket events only drive the status line. Card buttons
 * run a tool directly (no model call) or download a PDF; writes stop at a confirm card.
 * Messages sent while it works wait in a queue (`useMessageQueue`); Stop ends the work.
 * After a write, the tags the backend names are invalidated (and passed to `onInvalidate`).
 *
 * Input modalities:
 *  - Text (typed).
 *  - Voice: record a note → Whisper transcribes it → the text drops into the box
 *    for the user to review and send (never auto-sent).
 *  - Photo: attach image(s) → sent as vision input. A challan photo can drive the
 *    extract→create-challan tools (the agent decides, user confirms the write).
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useDispatch } from 'react-redux';
import { useSocket } from '../../context/socketContext';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import {
  useSendAssistantMessageMutation,
  useConfirmAssistantActionMutation,
  useRunAssistantActionMutation,
  useStopAssistantMutation,
  useTranscribeAssistantAudioMutation,
  useLazyGetAssistantConversationQuery,
} from '../../api/assistantApi';
import { useLazyDownloadBillPdfQuery } from '../../api/billApi';
import { useLazyDownloadChallanPdfQuery } from '../../api/challanApi';
import { useLazyDownloadQuotationPdfQuery } from '../../api/quotationApi';
import { baseApi, getErrorMessage, TAG_TYPES, type TagType } from '../../api/baseApi';
import type { AppDispatch } from '../../store';
import type {
  AssistantConfirmOverrides,
  AssistantActionRef,
  AssistantPageContext,
  AssistantProposedAction,
  AssistantRating,
  AssistantToolEvent,
  AssistantErrorEvent,
  AssistantRunResult,
  AssistantTurnDoneEvent,
} from '../../types';
import { useAssistantTurn, type ConfirmOutcome } from './useAssistantTurn';
import { useCurrentPageContext } from './pageContext';
import {
  ChatContext,
  MAX_IMAGES,
  type AssistantChatValue,
  type AssistantUpload,
} from './assistantChatContext';
import { useMessageQueue, type QueuedMessage } from './useMessageQueue';
import { shrinkImages } from '../../utils/shrinkImage';

const KNOWN_TAGS = new Set<string>(TAG_TYPES);

/** The backend's tags narrowed to ones this app knows, plus AuditLog (history tabs). */
function tagsToInvalidate(invalidate: string[]): TagType[] {
  const tags = invalidate.filter((t): t is TagType => KNOWN_TAGS.has(t));
  return Array.from(new Set<TagType>([...tags, 'AuditLog']));
}

/**
 * How an answered confirm card reads. An approved write that comes back as an
 * error with nothing to invalidate saved nothing, so it is `failed`, not `confirmed`.
 */
function confirmOutcome(approve: boolean, result: AssistantRunResult): ConfirmOutcome {
  if (!approve) return 'cancelled';
  if (result.status === 'error' && !result.invalidate?.length) return 'failed';
  return 'confirmed';
}

/** The id of the question on screen, so an answer can't land on another one. */
function questionIdOf(pending: AssistantProposedAction | null): string | undefined {
  const question = pending?.confirm;
  return question?.type === 'confirm' ? question.run?.runId : undefined;
}

/** Stopped before the message left the phone. */
const NOT_SENT = 'Stopped before the photos were sent.';

/** A request id the backend accepts (1-64 of A-Z a-z 0-9 _ -). */
function newTurnId(): string {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

/** How often a chat that waits for its answer is read again, in case the socket event is missed. */
const WAIT_POLL_MS = 5000;
/** Reads in a row that may fail before the wait is given up (about two minutes). */
const MAX_FAILED_READS = 24;

/**
 * The request was cut off on its way (network drop, a proxy's time limit), so the server may
 * still be working on it. A real answer from the backend, error or not, is never this.
 */
function wasCutOff(err: unknown): boolean {
  const status = (err as { status?: unknown } | null)?.status;
  return (
    status === 'FETCH_ERROR' ||
    status === 'TIMEOUT_ERROR' ||
    status === 'PARSING_ERROR' ||
    (typeof status === 'number' && (status === 502 || status === 504 || status === 524))
  );
}

/** The chat's own and personal data; everything else may have been changed by a turn. */
const NOT_CHANGED = new Set<TagType>(['Assistant', 'AssistantJob', 'Notification', 'Preset']);
const MAYBE_CHANGED = TAG_TYPES.filter(t => !NOT_CHANGED.has(t));

/** A chat whose answer comes later: a background run, or a request that was cut off. */
interface Waiting {
  conversationId: string;
  /** Cut off: the error to show if the server never got the message */
  lost?: { error: unknown; sent?: string };
}

export interface AssistantChatProviderProps {
  /** Replaces the page context from `AssistantPageContextProvider` (AI mode: the app frame's page). */
  pageContextOverride?: AssistantPageContext | null;
  /** Called with the invalidated tags after a write (AI mode forwards them to the app frame). */
  onInvalidate?: (tags: string[]) => void;
  children: ReactNode;
}

export default function AssistantChatProvider({
  pageContextOverride,
  onInvalidate,
  children,
}: AssistantChatProviderProps) {
  const { currentBusinessId } = useCurrentBusiness();
  const { socket } = useSocket();
  const [sendMessage] = useSendAssistantMessageMutation();
  const [confirmAction] = useConfirmAssistantActionMutation();
  const [runAction] = useRunAssistantActionMutation();
  const [stopTurn] = useStopAssistantMutation();
  const [transcribeAudio] = useTranscribeAssistantAudioMutation();
  const [opening, setOpening] = useState(false);
  const [fetchConversation] = useLazyGetAssistantConversationQuery();
  const [downloadBillPdf] = useLazyDownloadBillPdfQuery();
  const [downloadChallanPdf] = useLazyDownloadChallanPdfQuery();
  const [downloadQuotationPdf] = useLazyDownloadQuotationPdfQuery();
  const dispatch = useDispatch<AppDispatch>();

  const [turn, dispatchTurn] = useAssistantTurn();
  const [input, setInput] = useState('');
  // The page the user is on goes with each message; ✕ on the chip leaves it out until it changes.
  const pageFromProvider = useCurrentPageContext();
  const pageContext =
    pageContextOverride !== undefined ? (pageContextOverride ?? undefined) : pageFromProvider;
  const pageContextKey = JSON.stringify(pageContext ?? null);
  const [dismissedContext, setDismissedContext] = useState<string | null>(null);
  const activeContext =
    pageContext && pageContextKey !== dismissedContext ? pageContext : undefined;
  const [toolStatus, setToolStatus] = useState<string | null>(null);
  const [upload, setUpload] = useState<AssistantUpload | null>(null);
  const [pending, setPending] = useState<AssistantProposedAction | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stopping, setStopping] = useState(false);
  // Beside the parts, not in them: a tap must not scroll the chat like a new answer does
  const [ratings, setRatings] = useState<Record<string, AssistantRating | null>>({});
  const stoppingRef = useRef(false);
  /** Ends the upload of the message on its way; set while its photos go up. */
  const abortUpload = useRef<(() => void) | null>(null);
  const queue = useMessageQueue();
  const { setPaused: pauseQueue, clear: clearQueue } = queue;

  // Attachments staged for the next message.
  const [attachments, setAttachments] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);

  // Voice input.
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);

  const conversationId = useRef<string | undefined>(undefined);
  /** The open conversation, for views that highlight it (the ref is what requests read). */
  const [activeConversationId, setActiveConversationId] = useState<string | undefined>();
  const busyRef = useRef(false);
  /** Id of the request in flight; the server echoes it on that request's socket events. */
  const turnRef = useRef<string | undefined>(undefined);
  /** Bumped by New chat / a business switch, so a request still in flight is ignored when it lands. */
  const runRef = useRef(0);
  /** Set while the open chat waits for an answer that no request carries. */
  const [waiting, setWaiting] = useState<Waiting | null>(null);
  const waitingRef = useRef<Waiting | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  // --- WebSocket: progress only (tool status, errors). Answers and cards come from the HTTP result. ---
  useEffect(() => {
    if (!socket) return;
    /** Events for this turn only: idle, or (once known) another conversation's, are ignored. */
    const isOurs = (e: { conversationId: string; turnId?: string }) =>
      busyRef.current &&
      (e.turnId !== undefined
        ? e.turnId === turnRef.current
        : !conversationId.current || e.conversationId === conversationId.current);
    const onTool = (e: AssistantToolEvent) => {
      if (!isOurs(e)) return;
      setToolStatus(e.status === 'running' ? (e.label ?? 'Working…') : null);
    };
    const onError = (e: AssistantErrorEvent) => {
      if (!isOurs(e)) return;
      setError(e.error);
    };
    // A new chat learns its id before its answer, so a cut-off request can be picked up again
    const onStarted = (e: { conversationId: string; turnId?: string }) => {
      if (e.turnId && isOurs(e)) conversationId.current = e.conversationId;
    };
    socket.on('assistant:started', onStarted);
    socket.on('assistant:tool', onTool);
    socket.on('assistant:error', onError);
    return () => {
      socket.off('assistant:started', onStarted);
      socket.off('assistant:tool', onTool);
      socket.off('assistant:error', onError);
    };
  }, [socket]);

  const markStopping = (v: boolean) => {
    stoppingRef.current = v;
    setStopping(v);
  };

  const setBusyState = (v: boolean) => {
    busyRef.current = v;
    setBusy(v);
    setToolStatus(null);
    stoppingRef.current = false;
    setStopping(false);
    if (v) {
      turnRef.current = newTurnId();
      setError(null);
    }
  };

  /** A chat / confirm / button request failed: show why. */
  const failRequest = useCallback(
    (err: unknown) => {
      setError(getErrorMessage(err));
      pauseQueue(true);
    },
    [pauseQueue]
  );

  const wait = useCallback((next: Waiting | null) => {
    waitingRef.current = next;
    setWaiting(next);
  }, []);

  const refresh = (invalidate: string[]) => {
    const tags = tagsToInvalidate(invalidate);
    dispatch(baseApi.util.invalidateTags(tags));
    onInvalidate?.(tags);
  };

  /** Apply the HTTP result of a chat / confirm / button turn. */
  const applyResult = (result: AssistantRunResult) => {
    conversationId.current = result.conversationId;
    setActiveConversationId(result.conversationId);
    dispatchTurn({ type: 'result', result });
    wait(result.status === 'working' ? { conversationId: result.conversationId } : null);
    if (result.status === 'awaiting_confirmation') {
      setPending(result.action);
    } else {
      setPending(null);
      if (result.status === 'error') setError(result.error);
    }
    // Waiting messages go on after a good turn; Stop has already said whether they do
    if (!stoppingRef.current) pauseQueue(result.status === 'error');
    if (result.invalidate?.length) refresh(result.invalidate);
  };

  /** The answer of a chat the user has left: not shown, but what it saved is refreshed. */
  const refreshLate = (result: AssistantRunResult) => {
    if (result.invalidate?.length) refresh(result.invalidate);
  };

  /** The turn is over, unless its answer is still to come. */
  const endTurn = () => {
    if (!waitingRef.current) setBusyState(false);
  };

  /** A failed request: wait for the answer if the server may still be working, else say why. */
  const recoverOrFail = (err: unknown, sent?: string) => {
    if (wasCutOff(err) && conversationId.current) {
      setActiveConversationId(conversationId.current);
      wait({ conversationId: conversationId.current, lost: { error: err, sent } });
    } else {
      failRequest(err);
    }
  };

  // The answer of a waiting chat: from its socket event, else by reading the chat until it is done.
  const applyRef = useRef(applyResult);
  const refreshRef = useRef(refresh);
  useEffect(() => {
    applyRef.current = applyResult;
    refreshRef.current = refresh;
  });
  useEffect(() => {
    if (!waiting || !currentBusinessId) return;
    const { conversationId: id, lost } = waiting;
    let over = false;
    let failures = 0;
    let timer: ReturnType<typeof setTimeout>;
    const finish = (apply: () => void) => {
      over = true;
      wait(null);
      apply();
      if (!waitingRef.current) setBusyState(false);
    };
    const onDone = (e: AssistantTurnDoneEvent) => {
      if (over || lost || e.conversationId !== id) return;
      finish(() => applyRef.current(e.result));
    };
    const read = async () => {
      try {
        const convo = await fetchConversation({
          businessId: currentBusinessId,
          conversationId: id,
        }).unwrap();
        failures = 0;
        if (over) return;
        if (!convo.working) {
          const last = convo.parts.filter(p => p.kind === 'user').at(-1);
          if (lost?.sent !== undefined && last?.text !== lost.sent) {
            return finish(() => failRequest(lost.error));
          }
          return finish(() => {
            dispatchTurn({ type: 'load', parts: convo.parts });
            const last = convo.parts[convo.parts.length - 1];
            setPending(last?.kind === 'confirm' ? last.action : null);
            // What the turn saved was said in the answer that never came
            refreshRef.current(MAYBE_CHANGED);
          });
        }
      } catch (err) {
        failures += 1;
        if (over) return;
        if (failures >= MAX_FAILED_READS) return finish(() => failRequest(err));
      }
      timer = setTimeout(() => void read(), WAIT_POLL_MS);
    };
    timer = setTimeout(() => void read(), WAIT_POLL_MS);
    socket?.on('assistant:turn-done', onDone);
    return () => {
      over = true;
      clearTimeout(timer);
      socket?.off('assistant:turn-done', onDone);
    };
  }, [waiting, currentBusinessId, socket, fetchConversation, dispatchTurn, wait, failRequest]);

  // --- Image attachments ---
  const onPickImages = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files || []);
    e.target.value = ''; // allow re-picking the same file
    if (!picked.length) return;
    setAttachments(prev => {
      const next = [...prev, ...picked].slice(0, MAX_IMAGES);
      setPreviews(next.map(f => URL.createObjectURL(f)));
      return next;
    });
  };

  // Revoke staged previews (not the ones already handed to a sent message).
  const clearStagedPreviews = useCallback(() => {
    setPreviews(prev => {
      prev.forEach(url => URL.revokeObjectURL(url));
      return [];
    });
  }, []);

  const removeImage = (idx: number) => {
    setAttachments(prev => prev.filter((_, i) => i !== idx));
    setPreviews(prev => {
      const url = prev[idx];
      if (url) URL.revokeObjectURL(url);
      return prev.filter((_, i) => i !== idx);
    });
  };

  const send = async (text: string) => {
    const trimmed = text.trim();
    if ((!trimmed && attachments.length === 0) || !currentBusinessId) return;
    const message = { text: trimmed, files: attachments, previews, pageContext: activeContext };
    setInput('');
    setAttachments([]);
    setPreviews([]); // don't revoke — the message still displays them
    if (busyRef.current) queue.add(message);
    else await deliver(message);
  };

  /** Send a message to the backend. With a question open, it answers it in the user's words. */
  const deliver = async (message: Omit<QueuedMessage, 'id'>) => {
    if (!currentBusinessId) return;
    const { text: trimmed, files: sentFiles, previews: sentImages } = message;
    const answers = questionIdOf(pending);
    dispatchTurn({
      type: 'user',
      text: trimmed,
      images: sentImages.length ? sentImages : undefined,
    });
    setBusyState(true);
    const run = runRef.current;
    let uploadStopped = false;
    /** Progress of this run only; a newer chat must not show it. */
    const track = (next: AssistantUpload | null) => {
      if (run === runRef.current) setUpload(next);
    };
    try {
      let images: File[] | undefined;
      if (sentFiles.length) {
        track({ phase: 'preparing', done: 0, total: sentFiles.length });
        images = await shrinkImages(sentFiles, (done, total) =>
          track({ phase: 'preparing', done, total })
        );
        if (run === runRef.current && stoppingRef.current) return setError(NOT_SENT);
        track({ phase: 'uploading', percent: 0 });
      }
      const request = sendMessage({
        businessId: currentBusinessId,
        message: trimmed,
        conversationId: conversationId.current,
        images,
        turnId: turnRef.current,
        pageContext: message.pageContext,
        ...(answers ? { answers } : {}),
        // Once every byte is up the server is working: back to the usual status line
        onUploadProgress: images
          ? fraction => {
              if (fraction >= 1) abortUpload.current = null;
              track(
                fraction >= 1 ? null : { phase: 'uploading', percent: Math.round(fraction * 100) }
              );
            }
          : undefined,
      });
      if (images) {
        abortUpload.current = () => {
          uploadStopped = true;
          request.abort();
        };
      }
      const result = await request.unwrap();
      if (run !== runRef.current) return refreshLate(result);
      if (answers) dispatchTurn({ type: 'resolveConfirm', outcome: 'replaced' });
      applyResult(result);
    } catch (err) {
      if (run !== runRef.current) return;
      if (uploadStopped) setError(NOT_SENT);
      else recoverOrFail(err, trimmed);
    } finally {
      if (run === runRef.current) abortUpload.current = null;
      track(null);
      if (run === runRef.current) endTurn();
    }
  };

  /** Stop the work. Waiting messages are held, unless one of them is what the user wants instead. */
  const stopWork = async (holdQueue: boolean) => {
    if (!currentBusinessId || !busyRef.current) return;
    pauseQueue(holdQueue);
    if (stoppingRef.current) return;
    markStopping(true);
    abortUpload.current?.();
    const run = runRef.current;
    try {
      await stopTurn({
        businessId: currentBusinessId,
        conversationId: conversationId.current,
        turnId: turnRef.current,
      }).unwrap();
    } catch (err) {
      if (run !== runRef.current || !busyRef.current) return;
      markStopping(false);
      setError(getErrorMessage(err));
    }
  };

  const sendQueuedNow = (id: number) => {
    if (busyRef.current) {
      queue.moveFirst(id);
      void stopWork(false);
      return;
    }
    const message = queue.take(id);
    if (message) void deliver(message);
  };

  const editQueued = (id: number) => {
    const message = queue.take(id);
    if (!message) return;
    setInput(prev => [message.text, prev].filter(Boolean).join('\n'));
    setAttachments(prev => [...message.files, ...prev].slice(0, MAX_IMAGES));
    setPreviews(prev => [...message.previews, ...prev].slice(0, MAX_IMAGES));
  };

  const removeQueued = (id: number) => {
    queue.take(id)?.previews.forEach(url => URL.revokeObjectURL(url));
  };

  // The next waiting message goes once the turn is over and nothing is asked.
  const deliverRef = useRef(deliver);
  useEffect(() => {
    deliverRef.current = deliver;
  });
  const { items: queued, paused: queuePaused, take: takeQueued } = queue;
  useEffect(() => {
    if (busy || busyRef.current || pending || queuePaused || !queued.length) return;
    const next = takeQueued();
    if (next) void deliverRef.current(next);
  }, [busy, pending, queuePaused, queued, takeQueued]);

  // --- Voice input (record → transcribe → fill the box) ---
  const startRecording = async () => {
    if (!currentBusinessId) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = ev => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (!blob.size) return;
        setTranscribing(true);
        setError(null);
        try {
          const { text } = await transcribeAudio({
            businessId: currentBusinessId,
            audio: blob,
          }).unwrap();
          if (text) setInput(prev => (prev ? `${prev} ${text}` : text));
        } catch (err) {
          setError(getErrorMessage(err));
        } finally {
          setTranscribing(false);
        }
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setError('Microphone access was blocked. Allow mic access to use voice input.');
    }
  };

  const stopRecording = () => {
    recorderRef.current?.stop();
    recorderRef.current = null;
    setRecording(false);
  };

  const toggleRecording = () => (recording ? stopRecording() : startRecording());

  /**
   * Confirm or cancel the pending write; `overrides` carries a draft form's edited input,
   * `reason` why an issued bill may be touched.
   * On a failed request the card (or form, with its edits) stays actionable.
   */
  const respondToAction = async (
    approve: boolean,
    { overrides, reason }: { overrides?: AssistantConfirmOverrides; reason?: string } = {}
  ) => {
    if (!currentBusinessId || !conversationId.current || busyRef.current) return;
    const asked = questionIdOf(pending);
    setBusyState(true);
    const run = runRef.current;
    try {
      const result = await confirmAction({
        businessId: currentBusinessId,
        conversationId: conversationId.current,
        approve,
        ...(overrides ? { overrides } : {}),
        ...(reason ? { reason } : {}),
        ...(asked ? { runId: asked } : {}),
        turnId: turnRef.current,
      }).unwrap();
      if (run !== runRef.current) return refreshLate(result);
      dispatchTurn({ type: 'resolveConfirm', outcome: confirmOutcome(approve, result) });
      applyResult(result);
    } catch (err) {
      if (run === runRef.current) recoverOrFail(err);
    } finally {
      if (run === runRef.current) endTurn();
    }
  };

  /** A card button: download a PDF, or run a tool directly (no model call). */
  const onCardAction = async (action: AssistantActionRef) => {
    if (!currentBusinessId) return;
    if (action.kind === 'download') {
      setError(null);
      try {
        if (action.entity === 'bill') {
          await downloadBillPdf({
            businessId: currentBusinessId,
            billId: action.id,
            fileName: action.fileName,
          }).unwrap();
        } else if (action.entity === 'quotation') {
          await downloadQuotationPdf({
            businessId: currentBusinessId,
            id: action.id,
            fileName: action.fileName,
          }).unwrap();
        } else {
          await downloadChallanPdf({
            businessId: currentBusinessId,
            challanId: action.id,
            fileName: action.fileName,
          }).unwrap();
        }
      } catch (err) {
        setError(getErrorMessage(err));
      }
      return;
    }
    if (!conversationId.current || busyRef.current || pending) return;
    setBusyState(true);
    const run = runRef.current;
    try {
      const result = await runAction({
        businessId: currentBusinessId,
        conversationId: conversationId.current,
        tool: action.tool,
        input: action.input,
        turnId: turnRef.current,
      }).unwrap();
      if (run === runRef.current) applyResult(result);
    } catch (err) {
      if (run === runRef.current) failRequest(err);
    } finally {
      if (run === runRef.current) setBusyState(false);
    }
  };

  const newConversation = useCallback(() => {
    // Drop any request still in flight: its result, error and busy state belong to the old chat.
    runRef.current += 1;
    wait(null);
    busyRef.current = false;
    setBusy(false);
    stoppingRef.current = false;
    setStopping(false);
    abortUpload.current = null;
    setToolStatus(null);
    setUpload(null);
    setOpening(false);
    // Messages that never went are not lost: their text goes back to the box
    const unsent = clearQueue();
    unsent.forEach(m => m.previews.forEach(url => URL.revokeObjectURL(url)));
    if (unsent.length) {
      setInput(prev => [...unsent.map(m => m.text), prev].filter(Boolean).join('\n'));
    }
    conversationId.current = undefined;
    setActiveConversationId(undefined);
    dispatchTurn({ type: 'reset' });
    setPending(null);
    setError(null);
    setAttachments([]);
    clearStagedPreviews();
    recorderRef.current?.stop();
    recorderRef.current = null;
    setRecording(false);
  }, [dispatchTurn, clearStagedPreviews, wait, clearQueue]);

  // Switching business: the old conversation, its cards and links belong to the
  // previous business (every request would 404), so start a new one.
  const businessRef = useRef(currentBusinessId);
  useEffect(() => {
    if (businessRef.current === currentBusinessId) return;
    businessRef.current = currentBusinessId;
    newConversation();
  }, [currentBusinessId, newConversation]);

  /**
   * Reopen a stored conversation: its parts replace the chat, a waiting confirm is restored,
   * and the next message continues it. The chat that was open goes on working on the server.
   */
  const loadConversation = useCallback(
    async (id: string) => {
      if (!currentBusinessId) return;
      newConversation();
      const run = runRef.current;
      setOpening(true);
      try {
        const convo = await fetchConversation({
          businessId: currentBusinessId,
          conversationId: id,
        }).unwrap();
        if (run !== runRef.current) return;
        conversationId.current = convo._id;
        setActiveConversationId(convo._id);
        dispatchTurn({ type: 'load', parts: convo.parts });
        const last = convo.parts[convo.parts.length - 1];
        setPending(last?.kind === 'confirm' ? last.action : null);
        if (convo.working) {
          setBusyState(true);
          wait({ conversationId: convo._id });
        }
      } catch (err) {
        if (run === runRef.current) setError(getErrorMessage(err));
      } finally {
        if (run === runRef.current) setOpening(false);
      }
    },
    [currentBusinessId, newConversation, fetchConversation, dispatchTurn, wait]
  );

  const value: AssistantChatValue = {
    parts: turn.parts,
    input,
    setInput,
    busy,
    stopping,
    queue: queued,
    queuePaused,
    toolStatus,
    upload,
    pending,
    error,
    attachments,
    previews,
    recording,
    transcribing,
    activeContext,
    dismissContext: () => setDismissedContext(pageContextKey),
    conversationId: activeConversationId,
    ratings,
    setRating: (id, rating) => setRatings(prev => ({ ...prev, [id]: rating })),
    send,
    stop: () => stopWork(true),
    sendQueuedNow,
    editQueued,
    removeQueued,
    respondToAction,
    onCardAction,
    onPickImages,
    removeImage,
    toggleRecording,
    refresh,
    newChat: newConversation,
    loadConversation,
    opening,
  };

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}
