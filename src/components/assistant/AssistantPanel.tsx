/**
 * @file AssistantPanel
 * @description Conversational AI assistant, docked as a right-hand side panel
 * (VS Code style) that shifts the page content rather than overlaying it. Sends
 * messages to the backend agent loop and renders the chat as ordered parts
 * (user message, markdown answer, a tool's cards, a confirm card). Only the
 * final answer streams: a step that ends in tool calls is dropped and the
 * status line shows the tool's label instead. Card buttons run a tool directly
 * (no model call) or download a PDF; writes always stop at a confirm card.
 * After a write, the tags the backend names are invalidated so open pages
 * refresh. Controlled by the Layout header toggle; kept mounted
 * (hidden when closed) so conversation state survives open/close.
 *
 * Input modalities:
 *  - Text (typed).
 *  - Voice: record a note → Whisper transcribes it → the text drops into the box
 *    for the user to review and send (never auto-sent).
 *  - Photo: attach image(s) → sent as vision input. A challan photo can drive the
 *    extract→create-challan tools (the agent decides, user confirms the write).
 */
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useDispatch } from 'react-redux';
import { Button, IconButton, Notice, ResizeHandle } from '../ui';
import { useCssVarWidth, usePanelWidth } from '../../hooks/usePanelWidth';
import { useSocket } from '../../context/socketContext';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import {
  useSendAssistantMessageMutation,
  useConfirmAssistantActionMutation,
  useRunAssistantActionMutation,
  useTranscribeAssistantAudioMutation,
} from '../../api/assistantApi';
import { useLazyDownloadBillPdfQuery } from '../../api/billApi';
import { useLazyDownloadChallanPdfQuery } from '../../api/challanApi';
import { useLazyDownloadQuotationPdfQuery } from '../../api/quotationApi';
import { baseApi, getErrorMessage, TAG_TYPES, type TagType } from '../../api/baseApi';
import type { AppDispatch } from '../../store';
import type {
  AssistantConfirmOverrides,
  AssistantActionRef,
  AssistantDisplayBlock,
  AssistantProposedAction,
  AssistantToolEvent,
  AssistantErrorEvent,
  AssistantRunResult,
} from '../../types';
import { ConfirmBlock, DisplayBlocks, DraftBlock } from './blocks';
import { useAssistantTurn, type ChatPart, type ConfirmOutcome } from './useAssistantTurn';
import { pageContextLabel, useCurrentPageContext } from './pageContext';
import styles from './AssistantPanel.module.css';

type ConfirmCard = Extract<AssistantDisplayBlock, { type: 'confirm' }>;

interface AssistantPanelProps {
  open: boolean;
  onClose: () => void;
}

const SUGGESTIONS = [
  "What's the outstanding balance for my top client?",
  'Show me all overdue bills',
  'Search inventory for scaffolding pipes',
];

const MAX_IMAGES = 4;

/** Same breakpoint as the Layout's phone mode: the panel is full screen there. */
const PHONE_QUERY = '(max-width: 768px)';
/** Classic panel width in px: default, and the drag range. */
const PANEL_WIDTH = { defaultValue: 400, min: 320, max: 640 };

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

/** The confirm card for a proposed write; older backends send only a summary. */
function confirmCardOf(action: AssistantProposedAction): ConfirmCard {
  if (action.confirm?.type === 'confirm') return action.confirm;
  return {
    type: 'confirm',
    title: 'Confirm action',
    fields: [{ label: 'Action', value: { kind: 'text', value: action.summary } }],
    toolCallIds: [],
  };
}

// react-markdown is not in every page's bundle (the panel is in the Layout): it loads when
// the panel first opens, so an answer renders as markdown at once, never plain text first.
const loadMarkdown = () => import('./AssistantMarkdown');
const AssistantMarkdown = lazy(loadMarkdown);

/** An answer as markdown; plain text until the renderer has loaded. */
function MarkdownText({ text, onNavigate }: { text: string; onNavigate: () => void }) {
  return (
    <Suspense fallback={text}>
      <AssistantMarkdown text={text} onNavigate={onNavigate} />
    </Suspense>
  );
}

/** A request id the backend accepts (1-64 of A-Z a-z 0-9 _ -). */
function newTurnId(): string {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

export default function AssistantPanel({ open, onClose }: AssistantPanelProps) {
  const { currentBusinessId } = useCurrentBusiness();
  const { socket } = useSocket();
  const [sendMessage] = useSendAssistantMessageMutation();
  const [confirmAction] = useConfirmAssistantActionMutation();
  const [runAction] = useRunAssistantActionMutation();
  const [transcribeAudio] = useTranscribeAssistantAudioMutation();
  const [downloadBillPdf] = useLazyDownloadBillPdfQuery();
  const [downloadChallanPdf] = useLazyDownloadChallanPdfQuery();
  const [downloadQuotationPdf] = useLazyDownloadQuotationPdfQuery();
  const dispatch = useDispatch<AppDispatch>();

  const [turn, dispatchTurn] = useAssistantTurn();
  const [input, setInput] = useState('');
  // The page the user is on goes with each message; ✕ on the chip leaves it out until it changes.
  const pageContext = useCurrentPageContext();
  const pageContextKey = JSON.stringify(pageContext ?? null);
  const [dismissedContext, setDismissedContext] = useState<string | null>(null);
  const activeContext =
    pageContext && pageContextKey !== dismissedContext ? pageContext : undefined;
  const [toolStatus, setToolStatus] = useState<string | null>(null);
  const [pending, setPending] = useState<AssistantProposedAction | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Attachments staged for the next message.
  const [attachments, setAttachments] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);

  // Voice input.
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);

  const conversationId = useRef<string | undefined>(undefined);
  const busyRef = useRef(false);
  /** Id of the request in flight; the server echoes it on that request's socket events. */
  const turnRef = useRef<string | undefined>(undefined);
  /** Bumped by New chat / a business switch, so a request still in flight is ignored when it lands. */
  const runRef = useRef(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const panelRef = useRef<HTMLElement>(null);
  const [width, setWidth] = usePanelWidth('bpm.assistantPanel.width', PANEL_WIDTH);
  useCssVarWidth(panelRef, '--assistant-panel-w', width);

  const scrollToBottom = useCallback(() => {
    requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
    });
  }, []);

  useEffect(scrollToBottom, [turn, pending, previews, scrollToBottom]);

  useEffect(() => {
    if (open) void loadMarkdown();
  }, [open]);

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
    socket.on('assistant:tool', onTool);
    socket.on('assistant:error', onError);
    return () => {
      socket.off('assistant:tool', onTool);
      socket.off('assistant:error', onError);
    };
  }, [socket]);

  const setBusyState = (v: boolean) => {
    busyRef.current = v;
    setBusy(v);
    setToolStatus(null);
    if (v) {
      turnRef.current = newTurnId();
      setError(null);
    }
  };

  /** A chat / confirm / button request failed: show why. */
  const failRequest = (err: unknown) => {
    setError(getErrorMessage(err));
  };

  /** Apply the HTTP result of a chat / confirm / button turn. */
  const applyResult = (result: AssistantRunResult) => {
    conversationId.current = result.conversationId;
    dispatchTurn({ type: 'result', result });
    if (result.status === 'awaiting_confirmation') {
      setPending(result.action);
    } else {
      setPending(null);
      if (result.status === 'error') setError(result.error);
    }
    if (result.invalidate?.length) {
      dispatch(baseApi.util.invalidateTags(tagsToInvalidate(result.invalidate)));
    }
  };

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
    if ((!trimmed && attachments.length === 0) || !currentBusinessId || busy) return;

    const sentImages = previews; // ownership of these object URLs moves to the message
    const sentFiles = attachments;
    dispatchTurn({
      type: 'user',
      text: trimmed,
      images: sentImages.length ? sentImages : undefined,
    });
    setInput('');
    setAttachments([]);
    setPreviews([]); // don't revoke — the message still displays them
    setPending(null);
    setBusyState(true);
    const run = runRef.current;
    try {
      const result = await sendMessage({
        businessId: currentBusinessId,
        message: trimmed,
        conversationId: conversationId.current,
        images: sentFiles.length ? sentFiles : undefined,
        turnId: turnRef.current,
        pageContext: activeContext,
      }).unwrap();
      if (run === runRef.current) applyResult(result);
    } catch (err) {
      if (run === runRef.current) failRequest(err);
    } finally {
      if (run === runRef.current) setBusyState(false);
    }
  };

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
   * Confirm or cancel the pending write; `overrides` carries a draft form's edited input.
   * On a failed request the card (or form, with its edits) stays actionable.
   */
  const respondToAction = async (approve: boolean, overrides?: AssistantConfirmOverrides) => {
    if (!currentBusinessId || !conversationId.current || busyRef.current) return;
    setBusyState(true);
    const run = runRef.current;
    try {
      const result = await confirmAction({
        businessId: currentBusinessId,
        conversationId: conversationId.current,
        approve,
        ...(overrides ? { overrides } : {}),
        turnId: turnRef.current,
      }).unwrap();
      if (run !== runRef.current) return;
      dispatchTurn({ type: 'resolveConfirm', outcome: confirmOutcome(approve, result) });
      applyResult(result);
    } catch (err) {
      if (run === runRef.current) failRequest(err);
    } finally {
      if (run === runRef.current) setBusyState(false);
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

  /** After an in-app link is followed: on a phone the panel covers the page, so close it. */
  const onNavigate = useCallback(() => {
    if (window.matchMedia(PHONE_QUERY).matches) onClose();
  }, [onClose]);

  const newConversation = useCallback(() => {
    // Drop any request still in flight: its result, error and busy state belong to the old chat.
    runRef.current += 1;
    busyRef.current = false;
    setBusy(false);
    setToolStatus(null);
    conversationId.current = undefined;
    dispatchTurn({ type: 'reset' });
    setPending(null);
    setError(null);
    setAttachments([]);
    clearStagedPreviews();
    recorderRef.current?.stop();
    recorderRef.current = null;
    setRecording(false);
  }, [dispatchTurn, clearStagedPreviews]);

  // Switching business: the old conversation, its cards and links belong to the
  // previous business (every request would 404), so start a new one.
  const businessRef = useRef(currentBusinessId);
  useEffect(() => {
    if (businessRef.current === currentBusinessId) return;
    businessRef.current = currentBusinessId;
    newConversation();
  }, [currentBusinessId, newConversation]);

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    send(input);
  };

  const isEmpty = turn.parts.length === 0;
  const inputLocked = busy || !!pending;

  const renderPart = (part: ChatPart, i: number) => {
    switch (part.kind) {
      case 'user':
        return (
          <div key={`part-${i}`} className={`${styles.message} ${styles.user}`}>
            {part.images && part.images.length > 0 && (
              <div className={styles.messageImages}>
                {part.images.map((src, k) => (
                  <img key={k} src={src} alt="attachment" className={styles.messageImage} />
                ))}
              </div>
            )}
            {part.text}
          </div>
        );
      case 'text':
        return (
          <div key={`part-${i}`} className={styles.answer}>
            <MarkdownText text={part.text} onNavigate={onNavigate} />
          </div>
        );
      case 'display':
        return (
          <div key={`display-${part.toolCallId}`} className={styles.part}>
            <DisplayBlocks
              blocks={part.blocks}
              onAction={onCardAction}
              disabled={inputLocked}
              onNavigate={onNavigate}
            />
          </div>
        );
      case 'confirm': {
        const draft = part.action.draft;
        if (draft) {
          return (
            <div key={`part-${i}`} className={styles.part}>
              <DraftBlock
                block={draft}
                outcome={part.outcome}
                onSave={values => respondToAction(true, { [draft.toolCallId]: values })}
                onCancel={() => respondToAction(false)}
                disabled={busy}
              />
            </div>
          );
        }
        return (
          <div key={`part-${i}`} className={styles.part}>
            <ConfirmBlock
              block={confirmCardOf(part.action)}
              outcome={part.outcome}
              onConfirm={() => respondToAction(true)}
              onCancel={() => respondToAction(false)}
              disabled={busy}
            />
          </div>
        );
      }
    }
  };
  const canSend = !inputLocked && (!!input.trim() || attachments.length > 0);

  /**
   * Enter sends, Shift+Enter inserts a newline (desktop chat convention). On
   * touch devices the on-screen Enter key inserts a newline and the user taps
   * Send instead. Ignore Enter while an IME composition is in progress.
   */
  const onInputKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
    if (window.matchMedia('(pointer: coarse)').matches) return;
    e.preventDefault();
    if (canSend) send(input);
  };

  return (
    <aside
      ref={panelRef}
      className={`${styles.panel} ${open ? '' : styles.closed}`}
      aria-hidden={!open}
      aria-label="AI assistant"
    >
      <ResizeHandle
        {...PANEL_WIDTH}
        value={width}
        onChange={setWidth}
        edge="left"
        label="Resize assistant"
        className={styles.resize}
      />
      <header className={styles.header}>
        <span className={styles.title}>Assistant</span>
        <div className={styles.headerActions}>
          <button
            type="button"
            className={styles.headerBtn}
            onClick={newConversation}
            title="New conversation"
          >
            New chat
          </button>
          <button
            type="button"
            className={styles.headerBtn}
            onClick={onClose}
            aria-label="Close assistant"
            title="Close"
          >
            ✕
          </button>
        </div>
      </header>

      <div className={styles.messages} ref={scrollRef}>
        {isEmpty && (
          <div className={styles.empty}>
            <p className={styles.emptyTitle}>
              Ask about your business, attach a challan photo, or speak.
            </p>
            <div className={styles.suggestions}>
              {SUGGESTIONS.map(s => (
                <button key={s} type="button" className={styles.suggestion} onClick={() => send(s)}>
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {turn.parts.map(renderPart)}

        {busy && <div className={styles.status}>{toolStatus || 'Thinking…'}</div>}

        {error && (
          <Notice tone="danger" className={styles.part}>
            {error}
          </Notice>
        )}
      </div>

      {previews.length > 0 && (
        <div className={styles.attachmentStrip}>
          {previews.map((src, i) => (
            <div key={i} className={styles.thumb}>
              <img src={src} alt="pending attachment" className={styles.thumbImg} />
              <IconButton
                icon="close"
                label="Remove attachment"
                size="sm"
                className={styles.thumbRemove}
                onClick={() => removeImage(i)}
              />
            </div>
          ))}
        </div>
      )}

      {activeContext && (
        <div className={styles.contextStrip}>
          <span className={styles.contextChip}>
            <span className={styles.contextLabel}>{pageContextLabel(activeContext)}</span>
            <IconButton
              icon="close"
              size="sm"
              label="Don't send this page with the message"
              onClick={() => setDismissedContext(pageContextKey)}
            />
          </span>
        </div>
      )}

      <form className={styles.composer} onSubmit={onSubmit}>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          multiple
          className={styles.hiddenFile}
          onChange={onPickImages}
        />
        <textarea
          className={styles.input}
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={onInputKeyDown}
          rows={3}
          placeholder={
            pending
              ? 'Confirm or cancel above…'
              : recording
                ? 'Recording. Tap stop to end recording'
                : transcribing
                  ? 'Transcribing…'
                  : 'Ask anything…'
          }
          aria-label="Message the assistant"
          disabled={inputLocked}
        />
        <div className={styles.composerBar}>
          <div className={styles.composerTools}>
            <IconButton
              icon="paperclip"
              label="Attach photo"
              title="Attach photo"
              onClick={() => fileInputRef.current?.click()}
              disabled={inputLocked || attachments.length >= MAX_IMAGES}
            />
            <IconButton
              icon={recording ? 'stop' : 'mic'}
              label={recording ? 'Stop recording' : 'Record voice'}
              title={recording ? 'Stop recording' : 'Record voice'}
              tone={recording ? 'danger' : undefined}
              onClick={toggleRecording}
              disabled={inputLocked || transcribing}
            />
          </div>
          <span className={styles.composerHint}>Shift+Enter for new line</span>
          <Button type="submit" variant="primary" size="sm" disabled={!canSend}>
            Send
          </Button>
        </div>
      </form>
    </aside>
  );
}
