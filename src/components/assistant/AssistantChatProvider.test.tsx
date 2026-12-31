import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import type { Socket } from 'socket.io-client';
import AssistantChat from './AssistantChat';
import AssistantChatProvider from './AssistantChatProvider';
import { useAssistantChat } from './assistantChatContext';
import { WebSocketContext } from '../../context/socketContext';
import { renderWithProviders, signedIn } from '../../test/render';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';
import type { AssistantConversation } from '../../types';

if (!Element.prototype.scrollTo) Element.prototype.scrollTo = () => {};

const stored: AssistantConversation = {
  _id: 'c9',
  title: 'Pay Mehta',
  createdAt: '2026-12-10T10:00:00.000Z',
  updatedAt: '2026-12-10T10:05:00.000Z',
  parts: [
    { kind: 'user', text: 'record 1500 from Mehta', attachments: ['image', 'audio'] },
    {
      kind: 'confirm',
      action: {
        summary: 'Record payment',
        calls: [{ name: 'record_payment', input: { amount: 1500 } }],
        confirm: {
          type: 'confirm',
          title: 'Record payment',
          fields: [{ label: 'Amount', value: { kind: 'money', value: 1500 } }],
          toolCallIds: ['p1'],
        },
      },
    },
  ],
};

function Loader({ id }: { id: string }) {
  const { loadConversation, conversationId } = useAssistantChat();
  return (
    <>
      <button type="button" onClick={() => void loadConversation(id)}>
        Open {id}
      </button>
      <span>active {conversationId ?? 'none'}</span>
    </>
  );
}

function setup() {
  server.use(http.get(apiUrl('/businesses/biz-1/assistant/conversations/c9'), () => ok(stored)));
  return renderWithProviders(
    <AssistantChatProvider>
      <Loader id="c9" />
      <AssistantChat variant="panel" />
    </AssistantChatProvider>,
    { preloadedState: signedIn() }
  );
}

describe('AssistantChatProvider.loadConversation', () => {
  it('loadConversation renders stored parts and restores confirm', async () => {
    setup();
    await userEvent.click(screen.getByRole('button', { name: 'Open c9' }));
    expect(await screen.findByText('record 1500 from Mehta')).toBeInTheDocument();
    expect(screen.getByText('Photo')).toBeInTheDocument();
    expect(screen.getByText('Voice note')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /confirm/i })).toBeInTheDocument();
    expect(screen.getByText('active c9')).toBeInTheDocument();
    // a question without an id (older backend) can only be answered by its buttons
    expect(screen.getByLabelText('Message the assistant')).toBeDisabled();
  });

  it('counts the photos of a reopened message in one label', async () => {
    const many: AssistantConversation = {
      ...stored,
      parts: [{ kind: 'user', text: 'scan these', attachments: Array(30).fill('image') }],
    };
    setup();
    server.use(http.get(apiUrl('/businesses/biz-1/assistant/conversations/c9'), () => ok(many)));
    await userEvent.click(screen.getByRole('button', { name: 'Open c9' }));

    expect(await screen.findByText('30 photos')).toBeInTheDocument();
    expect(screen.queryByText('Photo')).not.toBeInTheDocument();
  });

  it('next message continues the loaded conversation', async () => {
    const bodies: Array<FormDataEntryValue | null> = [];
    server.use(
      http.get(apiUrl('/businesses/biz-1/assistant/conversations/c9'), () =>
        ok({ ...stored, parts: [{ kind: 'text', text: 'Earlier answer.' }] })
      ),
      http.post(apiUrl('/businesses/biz-1/assistant/chat'), async ({ request }) => {
        bodies.push((await request.formData()).get('conversationId'));
        return ok({ status: 'completed', conversationId: 'c9', message: 'Next.' });
      })
    );
    renderWithProviders(
      <AssistantChatProvider>
        <Loader id="c9" />
        <AssistantChat variant="panel" />
      </AssistantChatProvider>,
      { preloadedState: signedIn() }
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Open c9' }));
    expect(await screen.findByText('Earlier answer.')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Message the assistant'), 'and then?');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText('Next.')).toBeInTheDocument();
    expect(bodies).toEqual(['c9']);
  });

  it('shows an error when the conversation cannot load', async () => {
    server.use(
      http.get(apiUrl('/businesses/biz-1/assistant/conversations/c9'), () =>
        Response.json(
          { success: false, error: { code: 'NOT_FOUND', message: 'Conversation not found' } },
          { status: 404 }
        )
      )
    );
    renderWithProviders(
      <AssistantChatProvider>
        <Loader id="c9" />
        <AssistantChat variant="panel" />
      </AssistantChatProvider>,
      { preloadedState: signedIn() }
    );
    await userEvent.click(screen.getByRole('button', { name: 'Open c9' }));
    await waitFor(() => expect(screen.getByText(/not found/i)).toBeInTheDocument());
    expect(screen.getByText('active none')).toBeInTheDocument();
  });

  it('opens another chat while one works; the late answer only refreshes data', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>(r => (release = r));
    const refreshed = vi.fn();
    server.use(
      http.post(apiUrl('/businesses/biz-1/assistant/chat'), async () => {
        await gate;
        return ok({
          status: 'completed',
          conversationId: 'c1',
          message: 'Live.',
          invalidate: ['Payment'],
        });
      }),
      http.get(apiUrl('/businesses/biz-1/assistant/conversations/c9'), () => ok(stored))
    );
    renderWithProviders(
      <AssistantChatProvider onInvalidate={refreshed}>
        <Loader id="c9" />
        <AssistantChat variant="panel" />
      </AssistantChatProvider>,
      { preloadedState: signedIn() }
    );
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Message the assistant'), 'hi');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    await user.click(screen.getByRole('button', { name: 'Open c9' }));
    expect(await screen.findByText('record 1500 from Mehta')).toBeInTheDocument();
    release();
    await waitFor(() => expect(refreshed).toHaveBeenCalled());
    expect(screen.queryByText('Live.')).not.toBeInTheDocument();
    expect(screen.getByText('active c9')).toBeInTheDocument();
  });
});

describe('answers that come later', () => {
  type Handler = (e: unknown) => void;
  const run = {
    runId: 'r1',
    title: 'Updating 47 challans',
    risk: 'ask',
    state: 'running',
    total: 47,
    done: 10,
    failed: 0,
    leftOut: 0,
    undone: 0,
    items: [],
    invalidate: [],
  };
  const runDisplay = {
    toolCallId: 't1',
    toolName: 'run_on_many',
    display: [{ type: 'run', runId: 'r1', title: 'Update challan', total: 47 }],
  };

  function live(onInvalidate?: (tags: string[]) => void) {
    const handlers = new Map<string, Set<Handler>>();
    const socket = {
      on: (e: string, h: Handler) => handlers.set(e, (handlers.get(e) ?? new Set()).add(h)),
      off: (e: string, h: Handler) => handlers.get(e)?.delete(h),
    } as unknown as Socket;
    renderWithProviders(
      <WebSocketContext.Provider value={{ socket, isConnected: true }}>
        <AssistantChatProvider onInvalidate={onInvalidate}>
          <Loader id="c9" />
          <AssistantChat variant="panel" />
        </AssistantChatProvider>
      </WebSocketContext.Provider>,
      { preloadedState: signedIn() }
    );
    const emit = (event: string, data: unknown) =>
      act(() => handlers.get(event)?.forEach(h => h(data)));
    return { emit };
  }

  const box = () => screen.getByLabelText('Message the assistant');
  const working = () => screen.queryByRole('button', { name: 'Stop' });
  async function ask(text: string) {
    fireEvent.change(box(), { target: { value: text } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
  }

  afterEach(() => vi.useRealTimers());

  it('waits for a background run, then adds the answer from its event once', async () => {
    server.use(
      http.get(apiUrl('/businesses/biz-1/assistant/runs/r1'), () => ok(run)),
      http.post(apiUrl('/businesses/biz-1/assistant/chat'), () =>
        ok({ status: 'working', conversationId: 'c1', runId: 'r1', displays: [runDisplay] })
      )
    );
    const { emit } = live();
    await ask('update them all');
    expect(await screen.findByText('Updating 47 challans')).toBeInTheDocument();
    expect(working()).toBeInTheDocument();

    const done = (conversationId: string, message: string) => ({
      conversationId,
      result: { status: 'completed', conversationId, message, displays: [runDisplay] },
    });
    await emit('assistant:turn-done', done('other', 'Not mine.'));
    expect(working()).toBeInTheDocument();
    await emit('assistant:turn-done', done('c1', 'All 47 updated.'));
    expect(await screen.findByText('All 47 updated.')).toBeInTheDocument();
    expect(screen.queryByText('Not mine.')).not.toBeInTheDocument();
    expect(screen.getAllByText('Updating 47 challans')).toHaveLength(1);
    expect(working()).not.toBeInTheDocument();
  });

  it('picks up the answer of a request that was cut off', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let reads = 0;
    let turnId = '';
    const gate: { cut: () => void } = { cut: () => {} };
    server.use(
      http.post(apiUrl('/businesses/biz-1/assistant/chat'), async ({ request }) => {
        turnId = String((await request.formData()).get('turnId'));
        await new Promise<void>(r => (gate.cut = r));
        return new HttpResponse('<html>timeout</html>', { status: 524 });
      }),
      http.get(apiUrl('/businesses/biz-1/assistant/conversations/c1'), () => {
        reads += 1;
        const parts = [{ kind: 'user', text: 'long job' }];
        return ok(
          reads === 1
            ? { ...stored, _id: 'c1', parts, working: true }
            : { ...stored, _id: 'c1', parts: [...parts, { kind: 'text', text: 'Finished.' }] }
        );
      })
    );
    const refreshed = vi.fn();
    const { emit } = live(refreshed);
    await ask('long job');
    await waitFor(() => expect(turnId).toBeTruthy());
    await emit('assistant:started', { conversationId: 'c1', turnId });
    gate.cut();
    await waitFor(() => expect(screen.getByText('active c1')).toBeInTheDocument());
    await act(() => vi.advanceTimersByTimeAsync(5100));
    await waitFor(() => expect(reads).toBe(1));
    expect(working()).toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(5200));
    expect(await screen.findByText('Finished.')).toBeInTheDocument();
    expect(working()).not.toBeInTheDocument();
    // Nobody said what the turn saved
    expect(refreshed.mock.calls[0][0]).toEqual(expect.arrayContaining(['Payment', 'Challan']));
  });

  it('says why when the server never got the cut-off message', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    server.use(
      http.get(apiUrl('/businesses/biz-1/assistant/conversations/c9'), () =>
        ok({ ...stored, parts: [{ kind: 'user', text: 'earlier' }] })
      ),
      http.post(apiUrl('/businesses/biz-1/assistant/chat'), () => HttpResponse.error())
    );
    live();
    fireEvent.click(screen.getByRole('button', { name: 'Open c9' }));
    await screen.findByText('earlier');
    await ask('lost one');
    await act(() => vi.advanceTimersByTimeAsync(5200));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByText('lost one')).toBeInTheDocument();
    expect(working()).not.toBeInTheDocument();
  });

  it('shows the daily limit message and keeps what was typed', async () => {
    const message = "You have reached today's limit for AI features. It resets at midnight.";
    server.use(
      http.post(apiUrl('/businesses/biz-1/assistant/chat'), () =>
        HttpResponse.json(
          { success: false, error: { code: 'AI_LIMIT_REACHED', message } },
          { status: 429 }
        )
      )
    );
    live();
    await ask('one too many');
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.getByText('one too many')).toBeInTheDocument();
    expect(working()).not.toBeInTheDocument();
  });

  it('a reopened chat that still works waits for its answer', async () => {
    server.use(
      http.get(apiUrl('/businesses/biz-1/assistant/conversations/c9'), () =>
        ok({ ...stored, parts: [{ kind: 'user', text: 'go' }], working: true })
      )
    );
    const { emit } = live();
    fireEvent.click(screen.getByRole('button', { name: 'Open c9' }));
    await screen.findByText('go');
    await waitFor(() => expect(working()).toBeInTheDocument());
    await emit('assistant:turn-done', {
      conversationId: 'c9',
      result: { status: 'error', conversationId: 'c9', error: 'It broke.' },
    });
    expect(await screen.findByText('It broke.')).toBeInTheDocument();
    expect(working()).not.toBeInTheDocument();
  });

  it('answers the question on screen, by its id', async () => {
    const bodies: unknown[] = [];
    const [user, confirm] = stored.parts;
    const card = confirm.kind === 'confirm' ? confirm.action.confirm : undefined;
    const run = {
      runId: 'r7',
      ready: 1,
      records: [{ label: 'Mehta' }],
      leftOut: [],
      needsReason: 0,
    };
    server.use(
      http.get(apiUrl('/businesses/biz-1/assistant/conversations/c9'), () =>
        ok({
          ...stored,
          parts: [
            user,
            { kind: 'confirm', action: { summary: '', calls: [], confirm: { ...card, run } } },
          ],
        })
      ),
      http.post(apiUrl('/businesses/biz-1/assistant/confirm'), async ({ request }) => {
        bodies.push(await request.json());
        return ok({ status: 'completed', conversationId: 'c9', message: 'Saved.' });
      })
    );
    live();
    fireEvent.click(screen.getByRole('button', { name: 'Open c9' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm' }));
    expect(await screen.findByText('Saved.')).toBeInTheDocument();
    expect(bodies).toEqual([expect.objectContaining({ approve: true, runId: 'r7' })]);
  });
});

it('says a stored chat is opening instead of offering a new one', async () => {
  setup();
  server.use(
    http.get(apiUrl('/businesses/biz-1/assistant/conversations/c9'), () => delay('infinite'))
  );
  await userEvent.click(screen.getByRole('button', { name: 'Open c9' }));
  expect(await screen.findByText('Opening chat…')).toBeInTheDocument();
  expect(screen.queryByText(/Ask about your business/)).not.toBeInTheDocument();
});
