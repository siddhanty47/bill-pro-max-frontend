/**
 * @file AssistantChat
 * @description The chat view: messages (user bubble, markdown answer, a tool's cards,
 * confirm card or draft form), the page-context chip, staged photos and the composer.
 * State lives in `AssistantChatProvider`, so the side panel and AI mode's center stage
 * show the same conversation. `variant="stage"` caps the column width and centres it;
 * `variant="phone"` is the phone chat: one rounded box that starts at one line and holds the
 * chip and photos, a round send button, and its own scrolling (`usePhoneChatScroll`).
 * With `onAppLink`, a click on an in-app link inside the messages goes there instead of
 * the router (AI mode opens it in the app frame); new-tab links are left alone.
 */
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  type MouseEvent,
  type TouchEvent,
} from 'react';
import { Guide } from '../pictures';
import { Button, IconButton, Notice, CoinProgress, Spinner } from '../ui';
import type { AssistantDisplayBlock, AssistantProposedAction } from '../../types';
import {
  BillsTouched,
  ConfirmBlock,
  DisplayBlocks,
  DraftBlock,
  RecordList,
  recordRun,
} from './blocks';
import type { ChatPart } from './useAssistantTurn';
import { pageContextLabel } from './pageContext';
import {
  loadMarkdown,
  MAX_IMAGES,
  useAssistantChat,
  type AssistantUpload,
} from './assistantChatContext';
import { AnswerFeedback } from './AnswerFeedback';
import { MessageQueue } from './MessageQueue';
import { plainAnswer } from './plainAnswer';
import { usePhoneChatScroll } from './usePhoneChatScroll';
import styles from './AssistantChat.module.css';

type ConfirmCard = Extract<AssistantDisplayBlock, { type: 'confirm' }>;

const SUGGESTIONS = [
  "What's the outstanding balance for my top client?",
  'Show me all overdue bills',
  'Search inventory for scaffolding pipes',
];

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

/** The records a question covers; older backends send none. */
const questionOf = (action: AssistantProposedAction) =>
  action.confirm?.type === 'confirm' ? action.confirm.run : undefined;

// react-markdown loads when a chat view first shows, so an answer renders as markdown at
// once, never plain text first.
const AssistantMarkdown = lazy(loadMarkdown);

/** An answer as markdown; plain text until the renderer has loaded. */
function MarkdownText({ text, onNavigate }: { text: string; onNavigate: () => void }) {
  return (
    <Suspense fallback={text}>
      <AssistantMarkdown text={text} onNavigate={onNavigate} />
    </Suspense>
  );
}

/** An in-app path for a clicked link, or null (other origin, new tab, modified click). */
function appPathOf(e: MouseEvent<HTMLElement>): string | null {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
    return null;
  }
  const anchor = (e.target as HTMLElement).closest('a[href]');
  if (!(anchor instanceof HTMLAnchorElement) || anchor.target === '_blank') return null;
  const url = new URL(anchor.href, window.location.href);
  if (url.origin !== window.location.origin) return null;
  return `${url.pathname}${url.search}${url.hash}`;
}

export interface AssistantChatProps {
  variant: 'panel' | 'stage' | 'phone';
  /** Phone only: whether the chat is on screen (it stays mounted while closed). */
  visible?: boolean;
  /** Opens an in-app link somewhere other than the router (AI mode: the app frame). */
  onAppLink?: (to: string) => void;
  /** Called after an in-app link is followed (the phone panel closes itself). */
  onNavigate?: () => void;
}

const noop = () => {};

/** Dragging the chat down this far puts the keyboard away. */
const KEYBOARD_DRAG_PX = 24;

/** Parts grouped into exchanges: each starts at a user message. `start` is its first part's index. */
function turnsOf(parts: ChatPart[]): { start: number; parts: ChatPart[] }[] {
  const turns: { start: number; parts: ChatPart[] }[] = [];
  parts.forEach((part, i) => {
    if (part.kind === 'user' || turns.length === 0) turns.push({ start: i, parts: [part] });
    else turns[turns.length - 1].parts.push(part);
  });
  return turns;
}

export default function AssistantChat({
  variant,
  visible = true,
  onAppLink,
  onNavigate = noop,
}: AssistantChatProps) {
  const {
    parts,
    input,
    setInput,
    busy,
    stopping,
    queue,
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
    dismissContext,
    send,
    stop,
    sendQueuedNow,
    editQueued,
    removeQueued,
    respondToAction,
    onCardAction,
    onPickImages,
    removeImage,
    toggleRecording,
    opening,
  } = useAssistantChat();
  const phone = variant === 'phone';
  const {
    listRef: scrollRef,
    lastTurnRef,
    anchored,
    atEnd,
    onScroll,
    scrollToEnd,
  } = usePhoneChatScroll({ enabled: phone, visible, parts, busy, error });
  const fileInputRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const questionRef = useRef<HTMLDivElement>(null);
  const touchStartY = useRef(0);

  const scrollToBottom = useCallback(() => {
    requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
    });
  }, [scrollRef]);

  useEffect(() => {
    if (!phone) scrollToBottom();
  }, [phone, parts, pending, previews, scrollToBottom]);

  const onMessagesClick = (e: MouseEvent<HTMLDivElement>) => {
    if (!onAppLink) return;
    const to = appPathOf(e);
    if (to === null) return;
    e.preventDefault();
    e.stopPropagation();
    onAppLink(to);
  };

  /**
   * A plain yes or no to the question on screen is its Confirm or Cancel button (so a form's edits
   * and checks count); anything else is a message.
   */
  const submit = () => {
    const answer = pending && !busy && !attachments.length ? plainAnswer(input) : null;
    if (!answer) return void send(input);
    setInput('');
    if (answer === 'no') return void respondToAction(false);
    questionRef.current?.scrollIntoView?.({ block: 'nearest' });
    questionRef.current?.querySelector<HTMLButtonElement>('[data-answer="yes"]')?.click();
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (phone) inputRef.current?.blur(); // put the keyboard away, so the answer has the screen
    submit();
  };

  const isEmpty = parts.length === 0;
  const cardsLocked = busy || !!pending;
  // An older backend can't take a typed answer
  const inputLocked = !!pending && !questionOf(pending);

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
            {part.attachments && part.attachments.length > 0 && (
              <div className={styles.attachmentLabels}>
                {attachmentLabels(part.attachments).map(label => (
                  <span key={label}>{label}</span>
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
            {part.answerId && (
              <AnswerFeedback key={part.answerId} answerId={part.answerId} loaded={part.rating} />
            )}
          </div>
        );
      case 'display': {
        const run = recordRun(parts, i);
        if (run) {
          if (!run.length) return null;
          return (
            <div key={`display-${part.toolCallId}`} className={styles.part}>
              <RecordList
                records={run.map(p => ({ id: p.toolCallId, blocks: p.blocks }))}
                onAction={onCardAction}
                disabled={cardsLocked}
                onNavigate={onNavigate}
              />
            </div>
          );
        }
        return (
          <div key={`display-${part.toolCallId}`} className={styles.part}>
            <DisplayBlocks
              blocks={part.blocks}
              onAction={onCardAction}
              disabled={cardsLocked}
              onNavigate={onNavigate}
            />
          </div>
        );
      }
      case 'confirm': {
        const draft = part.action.draft;
        if (draft) {
          return (
            <div
              key={`part-${i}`}
              ref={part.outcome ? undefined : questionRef}
              className={styles.part}
            >
              {!part.outcome && <BillsTouched run={questionOf(part.action)} />}
              <DraftBlock
                block={draft}
                outcome={part.outcome}
                onSave={values =>
                  respondToAction(true, {
                    overrides: { [draft.toolCallId]: values },
                    ...(typeof values.reason === 'string' ? { reason: values.reason } : {}),
                  })
                }
                onCancel={() => respondToAction(false)}
                disabled={busy}
              />
            </div>
          );
        }
        return (
          <div
            key={`part-${i}`}
            ref={part.outcome ? undefined : questionRef}
            className={styles.part}
          >
            <ConfirmBlock
              block={confirmCardOf(part.action)}
              outcome={part.outcome}
              onConfirm={reason => respondToAction(true, { reason })}
              onCancel={() => respondToAction(false)}
              disabled={busy}
            />
          </div>
        );
      }
    }
  };
  const hasMessage = !!input.trim() || attachments.length > 0;
  const canSend = !inputLocked && hasMessage;

  /**
   * Enter sends, Shift+Enter inserts a newline (desktop chat convention). On
   * touch devices the on-screen Enter key inserts a newline and the user taps
   * Send instead. Ignore Enter while an IME composition is in progress.
   */
  const onInputKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
    if (window.matchMedia('(pointer: coarse)').matches) return;
    e.preventDefault();
    if (canSend) submit();
  };

  const progress = (
    <>
      {busy && upload ? (
        <UploadStatus upload={upload} />
      ) : (
        busy && (
          <div className={styles.status}>
            <Guide className={styles.statusGuide} />
            {stopping ? 'Stopping…' : toolStatus || 'Thinking…'}
          </div>
        )
      )}

      {error && (
        <Notice tone="danger" className={styles.part}>
          {error}
        </Notice>
      )}
    </>
  );

  const turns = phone ? turnsOf(parts) : [];
  const thread = phone ? (
    <>
      {turns.map((turn, t) => {
        const isLast = t === turns.length - 1;
        return (
          <div
            key={turn.start}
            ref={isLast ? lastTurnRef : undefined}
            className={`${styles.turn} ${isLast && anchored ? styles.turnFill : ''}`}
          >
            {turn.parts.map((part, i) => renderPart(part, turn.start + i))}
            {isLast && progress}
          </div>
        );
      })}
      {isEmpty && progress}
    </>
  ) : (
    <>
      {parts.map(renderPart)}
      {progress}
    </>
  );

  const stagedPhotos = previews.length > 0 && (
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
  );

  const pageChip = activeContext && (
    <div className={styles.contextStrip}>
      <span className={styles.contextChip}>
        <span className={styles.contextLabel}>{pageContextLabel(activeContext)}</span>
        <IconButton
          icon="close"
          size="sm"
          label="Don't send this page with the message"
          onClick={dismissContext}
        />
      </span>
    </div>
  );

  const onTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    touchStartY.current = e.touches[0].clientY;
  };
  const onTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    if (e.touches[0].clientY - touchStartY.current < KEYBOARD_DRAG_PX) return;
    if (document.activeElement === inputRef.current) inputRef.current?.blur();
  };

  return (
    <div
      className={[styles.chat, variant === 'stage' ? styles.stage : '', phone ? styles.phone : '']
        .filter(Boolean)
        .join(' ')}
    >
      <div
        className={styles.messages}
        ref={scrollRef}
        onClickCapture={onMessagesClick}
        {...(phone
          ? {
              role: 'log',
              'aria-label': 'Conversation',
              onScroll,
              onTouchStart,
              onTouchMove,
            }
          : {})}
      >
        {isEmpty && opening && <Spinner message="Opening chat…" />}
        {isEmpty && !opening && (
          <div className={styles.empty}>
            <Guide mood="wave" className={styles.emptyGuide} />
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

        {thread}
      </div>

      {!phone && stagedPhotos}
      {!phone && pageChip}

      <form className={styles.composer} onSubmit={onSubmit}>
        {phone && !atEnd && (
          <div className={styles.toLatest}>
            <IconButton
              icon="arrow-down"
              label="Go to latest"
              variant="floating"
              onClick={() => scrollToEnd()}
            />
          </div>
        )}
        <MessageQueue
          items={queue}
          waitsFor={busy ? 'turn' : pending ? 'answer' : queuePaused ? 'user' : 'turn'}
          onSendNow={sendQueuedNow}
          onEdit={id => {
            editQueued(id);
            inputRef.current?.focus();
          }}
          onRemove={removeQueued}
        />
        {phone && stagedPhotos}
        {phone && pageChip}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          multiple
          className={styles.hiddenFile}
          onChange={onPickImages}
        />
        {/* `data-value` mirrors the text so the phone box grows with it (see .inputWrap). */}
        <div className={styles.inputWrap} data-value={input}>
          <textarea
            ref={inputRef}
            className={styles.input}
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={onInputKeyDown}
            rows={phone ? 1 : 3}
            placeholder={
              recording
                ? 'Recording. Tap stop to end recording'
                : transcribing
                  ? 'Transcribing…'
                  : busy
                    ? 'Send the next message…'
                    : pending
                      ? 'Answer here or above…'
                      : 'Ask anything…'
            }
            aria-label="Message the assistant"
            disabled={inputLocked}
          />
        </div>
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
          {busy &&
            (phone ? (
              <IconButton
                // A new button per look: the two shapes must not blend into each other
                key={hasMessage ? 'beside-send' : 'main'}
                icon="stop"
                label="Stop"
                variant={hasMessage ? undefined : 'primary'}
                onClick={() => void stop()}
                disabled={stopping}
              />
            ) : (
              <Button size="sm" icon="stop" onClick={() => void stop()} disabled={stopping}>
                Stop
              </Button>
            ))}
          {busy && !hasMessage ? null : phone ? (
            <IconButton
              type="submit"
              icon="arrow-up"
              label="Send"
              variant="primary"
              disabled={!canSend}
            />
          ) : (
            <Button type="submit" variant="primary" size="sm" disabled={!canSend}>
              Send
            </Button>
          )}
        </div>
      </form>
    </div>
  );
}

/** A reopened message's files, counted: "30 photos", "Voice note". */
function attachmentLabels(kinds: ('image' | 'audio')[]): string[] {
  const photos = kinds.filter(k => k === 'image').length;
  const notes = kinds.length - photos;
  return [
    ...(photos ? [photos === 1 ? 'Photo' : `${photos} photos`] : []),
    ...(notes ? [notes === 1 ? 'Voice note' : `${notes} voice notes`] : []),
  ];
}

/** Photos on their way up: shrinking in the browser, then the upload, with a bar. */
function UploadStatus({ upload }: { upload: AssistantUpload }) {
  const preparing = upload.phase === 'preparing';
  return (
    <div className={styles.uploadStatus}>
      <span>
        {preparing ? (
          <>
            Preparing photos{' '}
            <span className="mono">
              {upload.done}/{upload.total}
            </span>
          </>
        ) : (
          <>
            Uploading photos <span className="mono">{upload.percent}%</span>
          </>
        )}
      </span>
      <CoinProgress
        value={preparing ? upload.done : upload.percent}
        max={preparing ? upload.total : 100}
        label={preparing ? 'Preparing photos' : 'Uploading photos'}
      />
    </div>
  );
}
