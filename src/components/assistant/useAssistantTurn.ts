/**
 * @file useAssistantTurn
 * @description The chat as an ordered list of parts (user message, assistant
 * text, a tool's display blocks, a confirm card), plus the text of the step
 * that is streaming now. Only the final step's text is kept: a step that ends
 * in tool calls is dropped on `stepEnd`, and the HTTP result's message is the
 * authoritative final answer. Displays are kept once per tool call, whether
 * they came over the socket or in the HTTP result.
 */
import { useReducer } from 'react';
import type {
  AssistantDisplayBlock,
  AssistantProposedAction,
  AssistantRunResult,
} from '../../types';

/** `failed`: approved, but the write errored and nothing was saved. */
export type ConfirmOutcome = 'confirmed' | 'cancelled' | 'failed';

export type ChatPart =
  | { kind: 'user'; text: string; images?: string[] }
  | { kind: 'text'; text: string }
  | { kind: 'display'; toolCallId: string; blocks: AssistantDisplayBlock[] }
  | { kind: 'confirm'; action: AssistantProposedAction; outcome?: ConfirmOutcome };

export interface AssistantTurnState {
  parts: ChatPart[];
  /** Streamed text by step; a step's text is removed when it ends in tool calls. */
  streaming: Record<number, string>;
}

export type AssistantTurnAction =
  | { type: 'user'; text: string; images?: string[] }
  | { type: 'delta'; step?: number; text: string }
  | { type: 'stepEnd'; step: number }
  | { type: 'display'; toolCallId: string; display: AssistantDisplayBlock[] }
  | { type: 'result'; result: AssistantRunResult }
  | { type: 'resolveConfirm'; outcome: ConfirmOutcome }
  | { type: 'clearStreaming' }
  | { type: 'reset' };

export const initialTurnState: AssistantTurnState = { parts: [], streaming: {} };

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
        streaming: {},
      };
    case 'delta': {
      // Older backends send no step: treat the whole turn as one step.
      const step = action.step ?? 0;
      return {
        ...state,
        streaming: { ...state.streaming, [step]: (state.streaming[step] ?? '') + action.text },
      };
    }
    case 'stepEnd': {
      if (!(action.step in state.streaming)) return state;
      const streaming = { ...state.streaming };
      delete streaming[action.step];
      return { ...state, streaming };
    }
    case 'display':
      if (hasDisplay(state.parts, action.toolCallId)) return state;
      return {
        ...state,
        parts: [
          ...state.parts,
          { kind: 'display', toolCallId: action.toolCallId, blocks: action.display },
        ],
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
        parts.push({ kind: 'text', text: result.message });
      } else if (result.status === 'awaiting_confirmation') {
        parts.push({ kind: 'confirm', action: result.action });
      }
      return { parts, streaming: {} };
    }
    case 'resolveConfirm': {
      for (let i = state.parts.length - 1; i >= 0; i--) {
        const part = state.parts[i];
        if (part.kind === 'confirm' && !part.outcome) {
          const parts = [...state.parts];
          parts[i] = { ...part, outcome: action.outcome };
          return { ...state, parts };
        }
      }
      return state;
    }
    case 'clearStreaming':
      if (Object.keys(state.streaming).length === 0) return state;
      return { ...state, streaming: {} };
    case 'reset':
      return initialTurnState;
  }
}

/** The text of the step streaming now (steps that ended in tool calls are gone). */
export function streamingText(state: AssistantTurnState): string {
  return Object.keys(state.streaming)
    .map(Number)
    .sort((a, b) => a - b)
    .map(step => state.streaming[step])
    .join('');
}

export function useAssistantTurn() {
  return useReducer(assistantTurnReducer, initialTurnState);
}
