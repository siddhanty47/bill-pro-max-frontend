/**
 * @file assistantChatContext
 * @description The context `AssistantChatProvider` fills and `useAssistantChat` reads.
 */
import { createContext, useContext } from 'react';
import type {
  AssistantActionRef,
  AssistantConfirmOverrides,
  AssistantPageContext,
  AssistantProposedAction,
  AssistantRating,
} from '../../types';
import type { ChatPart } from './useAssistantTurn';
import type { QueuedMessage } from './useMessageQueue';

/** Photos one message may carry (a batch of challans to scan; the backend takes 30). */
export const MAX_IMAGES = 30;

/** react-markdown loads when a chat view first shows (it is not in every page's bundle). */
export const loadMarkdown = () => import('./AssistantMarkdown');

/** Photos on their way up with a message: shrinking in the browser, then uploading. */
export type AssistantUpload =
  { phase: 'preparing'; done: number; total: number } | { phase: 'uploading'; percent: number };

export interface AssistantChatValue {
  parts: ChatPart[];
  input: string;
  setInput: (value: string) => void;
  busy: boolean;
  /** Stop was pressed; the record in progress is being finished. */
  stopping: boolean;
  /** Messages sent while it worked, in order. `queuePaused`: held after Stop or an error. */
  queue: QueuedMessage[];
  queuePaused: boolean;
  toolStatus: string | null;
  /** Set while the sent message's photos are being prepared or uploaded. */
  upload: AssistantUpload | null;
  pending: AssistantProposedAction | null;
  error: string | null;
  attachments: File[];
  previews: string[];
  recording: boolean;
  transcribing: boolean;
  /** The page sent with the next message (after the chip's ✕), if any. */
  activeContext: AssistantPageContext | undefined;
  dismissContext: () => void;
  conversationId: string | undefined;
  /** Ratings changed since the chat was loaded, by answer id (null = taken back). */
  ratings: Readonly<Record<string, AssistantRating | null>>;
  setRating: (answerId: string, rating: AssistantRating | null) => void;
  /** Send a message; while the assistant works it waits in `queue`. */
  send: (text: string) => Promise<void>;
  stop: () => Promise<void>;
  /** Stop the current work, if any, and send this waiting message. */
  sendQueuedNow: (id: number) => void;
  /** Put a waiting message back in the box. */
  editQueued: (id: number) => void;
  removeQueued: (id: number) => void;
  respondToAction: (
    approve: boolean,
    edits?: { overrides?: AssistantConfirmOverrides; reason?: string }
  ) => Promise<void>;
  onCardAction: (action: AssistantActionRef) => Promise<void>;
  onPickImages: (e: React.ChangeEvent<HTMLInputElement>) => void;
  removeImage: (idx: number) => void;
  toggleRecording: () => void;
  /** Refresh what a write made stale (here, and in AI mode's app frame). */
  refresh: (tags: string[]) => void;
  newChat: () => void;
  /** Reopen a stored conversation; one still at work in the open chat goes on without it. */
  loadConversation: (id: string) => Promise<void>;
  /** A stored conversation is being fetched. */
  opening: boolean;
}

export const ChatContext = createContext<AssistantChatValue | null>(null);

export function useAssistantChat(): AssistantChatValue {
  const value = useContext(ChatContext);
  if (!value) throw new Error('useAssistantChat must be used inside AssistantChatProvider');
  return value;
}
