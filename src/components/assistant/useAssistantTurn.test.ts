import { describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import {
  assistantTurnReducer as reduce,
  initialTurnState,
  streamingText,
  useAssistantTurn,
  type AssistantTurnAction,
  type AssistantTurnState,
} from './useAssistantTurn';
import type { AssistantDisplayBlock } from '../../types';

const stats: AssistantDisplayBlock[] = [
  { type: 'stats', items: [{ label: 'Due', value: { kind: 'money', value: 100 } }] },
];

const run = (...actions: AssistantTurnAction[]): AssistantTurnState =>
  actions.reduce(reduce, initialTurnState);

describe('assistantTurnReducer', () => {
  it('stepEnd drops narration so only the final step text remains', () => {
    const state = run(
      { type: 'delta', step: 0, text: 'Let me look ' },
      { type: 'delta', step: 0, text: 'that up.' },
      { type: 'stepEnd', step: 0 },
      { type: 'delta', step: 1, text: 'You have 3 overdue bills.' }
    );

    expect(streamingText(state)).toBe('You have 3 overdue bills.');
  });

  it('ignores stepEnd for a step that streamed nothing', () => {
    const before = run({ type: 'delta', step: 1, text: 'Hi' });

    expect(reduce(before, { type: 'stepEnd', step: 0 })).toBe(before);
  });

  it('treats deltas without a step as one step', () => {
    const state = run({ type: 'delta', text: 'a' }, { type: 'delta', text: 'b' });

    expect(streamingText(state)).toBe('ab');
  });

  it('display de-duplicates by toolCallId', () => {
    const state = run(
      { type: 'display', toolCallId: 't1', display: stats },
      { type: 'display', toolCallId: 't1', display: stats },
      {
        type: 'result',
        result: {
          status: 'completed',
          conversationId: 'c1',
          message: 'Done.',
          displays: [
            { toolCallId: 't1', toolName: 'x', display: stats },
            { toolCallId: 't2', toolName: 'y', display: stats },
          ],
        },
      }
    );

    expect(state.parts.map(p => (p.kind === 'display' ? p.toolCallId : p.kind))).toEqual([
      't1',
      't2',
      'text',
    ]);
  });

  it('a result replaces streaming text with the final answer', () => {
    const state = run(
      { type: 'user', text: 'hi' },
      { type: 'delta', step: 0, text: 'Hel' },
      { type: 'result', result: { status: 'completed', conversationId: 'c1', message: 'Hello.' } }
    );

    expect(state.streaming).toEqual({});
    expect(state.parts).toEqual([
      { kind: 'user', text: 'hi', images: undefined },
      { kind: 'text', text: 'Hello.' },
    ]);
  });

  it('skips an empty final message', () => {
    const state = run({
      type: 'result',
      result: { status: 'completed', conversationId: 'c1', message: '  ' },
    });

    expect(state.parts).toEqual([]);
  });

  it('adds a confirm part for an awaiting result and resolves the latest one', () => {
    const action = { summary: 'Create challan', calls: [] };
    const awaiting = run({
      type: 'result',
      result: { status: 'awaiting_confirmation', conversationId: 'c1', action },
    });
    expect(awaiting.parts).toEqual([{ kind: 'confirm', action }]);

    const resolved = reduce(awaiting, { type: 'resolveConfirm', outcome: 'cancelled' });
    expect(resolved.parts).toEqual([{ kind: 'confirm', action, outcome: 'cancelled' }]);
    expect(reduce(resolved, { type: 'resolveConfirm', outcome: 'confirmed' })).toBe(resolved);
  });

  it('keeps displays from an error result', () => {
    const state = run({
      type: 'result',
      result: {
        status: 'error',
        conversationId: 'c1',
        error: 'Failed',
        displays: [{ toolCallId: 't1', toolName: 'x', display: stats }],
      },
    });

    expect(state.parts).toEqual([{ kind: 'display', toolCallId: 't1', blocks: stats }]);
  });

  it('clearStreaming drops stale streamed text but keeps parts', () => {
    const state = run(
      { type: 'user', text: 'hi' },
      { type: 'delta', step: 0, text: 'Stale' },
      { type: 'clearStreaming' }
    );

    expect(streamingText(state)).toBe('');
    expect(state.parts).toHaveLength(1);
    expect(reduce(state, { type: 'clearStreaming' })).toBe(state);
  });

  it('reset clears everything', () => {
    const state = run({ type: 'user', text: 'hi' }, { type: 'reset' });

    expect(state).toEqual(initialTurnState);
  });
});

describe('useAssistantTurn', () => {
  it('exposes state and dispatch', () => {
    const { result } = renderHook(() => useAssistantTurn());

    act(() => result.current[1]({ type: 'user', text: 'hello' }));

    expect(result.current[0].parts).toHaveLength(1);
  });
});
