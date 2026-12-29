/**
 * @file useAssistantTurn
 * @description The chat as an ordered list of parts (user message, a tool's display
 * blocks, the assistant's answer, a confirm card). A turn's output is added once, from
 * the HTTP result: its displays (the backend keeps only the ones that belong with the
 * answer) then the final message or confirm card. Nothing is shown while the turn runs
 * except the panel's status line, so a rendered answer never changes.
 */
import { useReducer } from 'react';
import type {
  AssistantDisplayBlock,
  AssistantProposedAction,
  AssistantRating,
  AssistantRunResult,
  AssistantViewPart,
} from '../../types';

/**
 * `failed`: approved, but the write errored and nothing was saved. `replaced`: the user answered
 * in their own words, so it was not done and the assistant took the message instead.
 */
export type ConfirmOutcome = 'confirmed' | 'cancelled' | 'failed' | 'replaced';

export type ChatPart =
  | {
      kind: 'user';
      text: string;
      images?: string[];
      /** A reopened chat's attachments: their files aren't stored, only what they were. */
      attachments?: Array<'image' | 'audio'>;
    }
  | { kind: 'text'; text: string; answerId?: string; rating?: AssistantRating }
  | { kind: 'display'; toolCallId: string; blocks: AssistantDisplayBlock[] }
  | { kind: 'confirm'; action: AssistantProposedAction; outcome?: ConfirmOutcome };

export interface AssistantTurnState {
  parts: ChatPart[];
}

export type AssistantTurnAction =
  | { type: 'user'; text: string; images?: string[] }
  | { type: 'result'; result: AssistantRunResult }
  | { type: 'resolveConfirm'; outcome: ConfirmOutcome }
  | { type: 'load'; parts: AssistantViewPart[] }
  | { type: 'reset' };

export const initialTurnState: AssistantTurnState = { parts: [] };

function hasDisplay(parts: ChatPart[], toolCallId: string): boolean {
  return parts.some(p => p.kind === 'display' && p.toolCallId === toolCallId);
}

export function assistantTurnReducer(
  state: AssistantTurnState,
  action: AssistantTurnAction
): AssistantTurnState {
  switch (action.type) {
    case 'user':
      return {
        parts: [...state.parts, { kind: 'user', text: action.text, images: action.images }],
      };
    case 'result': {
      const { result } = action;
      const parts = [...state.parts];
      for (const d of result.displays ?? []) {
        if (!hasDisplay(parts, d.toolCallId)) {
          parts.push({ kind: 'display', toolCallId: d.toolCallId, blocks: d.display });
        }
      }
      if (result.status === 'completed' && result.message.trim()) {
        const { message: text, answerId } = result;
        parts.push({ kind: 'text', text, ...(answerId ? { answerId } : {}) });
      } else if (result.status === 'awaiting_confirmation') {
        parts.push({ kind: 'confirm', action: result.action });
      }
      return { parts };
    }
    case 'resolveConfirm': {
      for (let i = state.parts.length - 1; i >= 0; i--) {
        const part = state.parts[i];
        if (part.kind === 'confirm' && !part.outcome) {
          const parts = [...state.parts];
          parts[i] = { ...part, outcome: action.outcome };
          return { parts };
        }
      }
      return state;
    }
    case 'load':
      return { parts: action.parts.map(p => ({ ...p })) };
    case 'reset':
      return initialTurnState;
  }
}

export function useAssistantTurn() {
  return useReducer(assistantTurnReducer, initialTurnState);
}
