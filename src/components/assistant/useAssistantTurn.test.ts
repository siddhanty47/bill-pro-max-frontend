import { describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import {
  assistantTurnReducer as reduce,
  initialTurnState,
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
  it('load replaces parts', () => {
    const before = reduce(initialTurnState, { type: 'user', text: 'old' });
    const after = reduce(before, {
      type: 'load',
      parts: [
        { kind: 'user', text: 'scan this', attachments: ['image'] },
        { kind: 'display', toolCallId: 't1', blocks: stats },
        { kind: 'text', text: 'Done.' },
      ],
    });
    expect(after.parts).toEqual([
      { kind: 'user', text: 'scan this', attachments: ['image'] },
      { kind: 'display', toolCallId: 't1', blocks: stats },
      { kind: 'text', text: 'Done.' },
    ]);
  });

  it('a result adds its displays once each, then the answer', () => {
    const state = run({
      type: 'result',
      result: {
        status: 'completed',
        conversationId: 'c1',
        message: 'Done.',
        displays: [
          { toolCallId: 't1', toolName: 'x', display: stats },
          { toolCallId: 't1', toolName: 'x', display: stats },
          { toolCallId: 't2', toolName: 'y', display: stats },
        ],
      },
    });

    expect(state.parts.map(p => (p.kind === 'display' ? p.toolCallId : p.kind))).toEqual([
      't1',
      't2',
      'text',
    ]);
  });

  it('a result adds the final answer after the user message', () => {
    const state = run(
      { type: 'user', text: 'hi' },
      { type: 'result', result: { status: 'completed', conversationId: 'c1', message: 'Hello.' } }
    );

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
