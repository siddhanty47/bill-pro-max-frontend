import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { http } from 'msw';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';
import { setupStore } from '../store';
import { assistantApi } from '../api/assistantApi';
import {
  ASSISTANT_DEBUG_KEY,
  MAX_TRACES,
  assistantDebugConsole,
  assistantDebugHeaders,
  installAssistantDebug,
  isAssistantDebugOn,
  logAssistantTrace,
} from './assistantDebug';
import type { AssistantDebugTrace } from '../types';

const trace = (over: Partial<AssistantDebugTrace> = {}): AssistantDebugTrace => ({
  entry: 'chat',
  startedAt: '2026-12-12T10:00:00.000Z',
  durationMs: 1200,
  events: [
    { t: 0, kind: 'system_prompt', data: { stable: 'rules', dynamic: 'today' } },
    { t: 1, kind: 'model_request', step: 0, data: { messageCount: 1, messages: [] } },
    {
      t: 800,
      kind: 'model_response',
      step: 0,
      data: { stopReason: 'tool_use', toolCalls: [{ id: 't1', name: 'list_challans', input: {} }] },
    },
    {
      t: 900,
      kind: 'tool_result',
      step: 0,
      data: {
        results: [
          { name: 'list_challans', isError: false },
          { name: 'x', isError: true },
        ],
      },
    },
    { t: 950, kind: 'model_response', step: 1, data: { stopReason: 'end_turn', toolCalls: [] } },
    { t: 990, kind: 'step_limit', data: {} },
  ],
  ...over,
});

describe('assistant debug traces', () => {
  let group: ReturnType<typeof vi.spyOn>;
  let log: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    group = vi.spyOn(console, 'groupCollapsed').mockImplementation(() => {});
    log = vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'groupEnd').mockImplementation(() => {});
    assistantDebugConsole.clear();
  });

  afterEach(() => {
    window.localStorage.removeItem(ASSISTANT_DEBUG_KEY);
    vi.restoreAllMocks();
  });

  it('is off by default and toggles from the console helper', () => {
    installAssistantDebug();
    expect(isAssistantDebugOn()).toBe(false);
    expect(assistantDebugHeaders()).toEqual({});

    expect(window.bpmAssistantDebug!.on()).toMatch(/on/);
    expect(window.bpmAssistantDebug!.enabled).toBe(true);
    expect(assistantDebugHeaders()).toEqual({ 'X-Assistant-Debug': '1' });

    window.bpmAssistantDebug!.off();
    expect(isAssistantDebugOn()).toBe(false);
  });

  it('reads as off when storage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(isAssistantDebugOn()).toBe(false);
  });

  it('prints a trace as a group per event and keeps it for dump()', () => {
    logAssistantTrace({ status: 'completed', debug: trace() });

    const titles = group.mock.calls.map(c => c[0]);
    expect(titles[0]).toBe('[assistant] chat · completed · 1200ms · 6 events');
    expect(titles).toContain('+0ms System prompt');
    expect(titles).toContain('+1ms Sent to model · step 0 (1 messages)');
    expect(titles).toContain('+800ms Model replied · step 0 → list_challans');
    expect(titles).toContain('+900ms Tool results · step 0 list_challans, x ✗');
    expect(titles).toContain('+950ms Model replied · step 1 (end_turn)');
    expect(titles).toContain('+990ms Step limit reached');
    expect(assistantDebugConsole.traces).toHaveLength(1);

    log.mockClear();
    expect(assistantDebugConsole.dump()).toBe('1 trace(s) printed above.');
    expect(JSON.parse(log.mock.calls[0][0] as string)).toHaveLength(1);
  });

  it('ignores a result without a trace and keeps only the latest traces', () => {
    logAssistantTrace({ status: 'completed' });
    logAssistantTrace(null);
    expect(group).not.toHaveBeenCalled();

    for (let i = 0; i < MAX_TRACES + 3; i++) logAssistantTrace({ debug: trace({ durationMs: i }) });
    expect(assistantDebugConsole.traces).toHaveLength(MAX_TRACES);
    expect(assistantDebugConsole.traces[0].durationMs).toBe(3);
  });

  it('sends the debug header on assistant requests while on and logs the returned trace', async () => {
    const store = setupStore();
    const seen: Array<string | null> = [];
    server.use(
      http.post(apiUrl('/businesses/b1/assistant/chat'), ({ request }) => {
        seen.push(request.headers.get('X-Assistant-Debug'));
        return ok({ status: 'completed', conversationId: 'c1', message: 'Hi', debug: trace() });
      }),
      http.post(apiUrl('/businesses/b1/assistant/action'), ({ request }) => {
        seen.push(request.headers.get('X-Assistant-Debug'));
        return ok({ status: 'completed', conversationId: 'c1', message: '' });
      })
    );

    await store.dispatch(
      assistantApi.endpoints.sendAssistantMessage.initiate({ businessId: 'b1', message: 'hi' })
    );
    assistantDebugConsole.on();
    await store.dispatch(
      assistantApi.endpoints.runAssistantAction.initiate({
        businessId: 'b1',
        conversationId: 'c1',
        tool: 'get_bill',
        input: {},
      })
    );

    expect(seen).toEqual([null, '1']);
    expect(assistantDebugConsole.traces).toHaveLength(1);
  });
});
