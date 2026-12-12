/**
 * @file AssistantChat
 * @description The chat view: messages (user bubble, markdown answer, a tool's cards,
 * confirm card or draft form), the page-context chip, staged photos and the composer.
 * State lives in `AssistantChatProvider`, so the side panel and AI mode's center stage
 * show the same conversation. `variant="stage"` caps the column width and centres it.
 * With `onAppLink`, a click on an in-app link inside the messages goes there instead of
 * the router (AI mode opens it in the app frame); new-tab links are left alone.
 */
import { lazy, Suspense, useCallback, useEffect, useRef, type MouseEvent } from 'react';
import { Button, IconButton, Notice, ProgressBar } from '../ui';
import type { AssistantDisplayBlock, AssistantProposedAction } from '../../types';
import { ConfirmBlock, DisplayBlocks, DraftBlock } from './blocks';
import type { ChatPart } from './useAssistantTurn';
import { pageContextLabel } from './pageContext';
import {
  loadMarkdown,
  MAX_IMAGES,
  useAssistantChat,
  type AssistantUpload,
} from './assistantChatContext';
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
  variant: 'panel' | 'stage';
  /** Opens an in-app link somewhere other than the router (AI mode: the app frame). */
  onAppLink?: (to: string) => void;
  /** Called after an in-app link is followed (the phone panel closes itself). */
  onNavigate?: () => void;
}

const noop = () => {};

export default function AssistantChat({
  variant,
  onAppLink,
  onNavigate = noop,
}: AssistantChatProps) {
  const {
    parts,
    input,
    setInput,
    busy,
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
    respondToAction,
    onCardAction,
    onPickImages,
    removeImage,
    toggleRecording,
  } = useAssistantChat();
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const scrollToBottom = useCallback(() => {
    requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
    });
  }, []);

  useEffect(scrollToBottom, [parts, pending, previews, scrollToBottom]);

  const onMessagesClick = (e: MouseEvent<HTMLDivElement>) => {
    if (!onAppLink) return;
    const to = appPathOf(e);
    if (to === null) return;
    e.preventDefault();
    e.stopPropagation();
    onAppLink(to);
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    send(input);
  };

  const isEmpty = parts.length === 0;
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
            {part.attachments && part.attachments.length > 0 && (
              <div className={styles.attachmentLabels}>
                {part.attachments.map((kind, k) => (
                  <span key={k}>{kind === 'image' ? 'Photo' : 'Voice note'}</span>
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
    <div className={`${styles.chat} ${variant === 'stage' ? styles.stage : ''}`}>
      <div className={styles.messages} ref={scrollRef} onClickCapture={onMessagesClick}>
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

        {parts.map(renderPart)}

        {busy && upload ? (
          <UploadStatus upload={upload} />
        ) : (
          busy && <div className={styles.status}>{toolStatus || 'Thinking…'}</div>
        )}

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
              onClick={dismissContext}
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
    </div>
  );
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
      <ProgressBar
        value={preparing ? upload.done : upload.percent}
        max={preparing ? upload.total : 100}
        label={preparing ? 'Preparing photos' : 'Uploading photos'}
      />
    </div>
  );
}
