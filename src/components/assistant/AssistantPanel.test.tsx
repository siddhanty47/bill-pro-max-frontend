import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { Socket } from 'socket.io-client';
import AssistantPanel from './AssistantPanel';
import AssistantChatProvider from './AssistantChatProvider';
import AssistantPageContextProvider from './AssistantPageContextProvider';
import { useAssistantPageContext, type PageContextPart } from './pageContext';
import { WebSocketContext } from '../../context/socketContext';
import { renderWithProviders, signedIn } from '../../test/render';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';
import { baseApi } from '../../api/baseApi';
import { setCurrentBusiness } from '../../store/authSlice';
import type { AssistantDisplayBlock, AssistantRunResult } from '../../types';
import type { PostWithProgressArgs } from '../../api/postWithProgress';

/**
 * Photo sends go through XMLHttpRequest for upload progress, and MSW's XHR interceptor
 * hangs on a jsdom FormData body. Stand in with fetch, reporting progress around a gate
 * a test can hold shut.
 */
const upload = vi.hoisted(() => ({ gate: Promise.resolve(), shrinkGate: Promise.resolve() }));
vi.mock('../../utils/shrinkImage', () => ({
  shrinkImages: async (files: File[], onProgress?: (done: number, total: number) => void) => {
    onProgress?.(1, files.length);
    await upload.shrinkGate;
    return files;
  },
}));
vi.mock('../../api/postWithProgress', () => ({
  postWithProgress: async ({ url, body, onUploadProgress }: PostWithProgressArgs) => {
    onUploadProgress(0.5);
    await upload.gate;
    onUploadProgress(1);
    const res = await fetch(`http://api.test/api/v1${url}`, { method: 'POST', body });
    return { data: await res.json() };
  },
}));

if (!Element.prototype.scrollTo) Element.prototype.scrollTo = () => {};

type Handler = (payload: unknown) => void;

function makeSocket() {
  const handlers = new Map<string, Handler>();
  const socket = {
    on: vi.fn((event: string, fn: Handler) => handlers.set(event, fn)),
    off: vi.fn((event: string) => handlers.delete(event)),
  };
  return {
    socket: socket as unknown as Socket,
    emit: (event: string, payload: unknown) => act(() => handlers.get(event)?.(payload)),
  };
}

function renderPanel(opts: { socket?: Socket | null; onClose?: () => void } = {}) {
  const onClose = opts.onClose ?? vi.fn();
  const utils = renderWithProviders(
    <WebSocketContext.Provider value={{ socket: opts.socket ?? null, isConnected: true }}>
      <AssistantChatProvider>
        <AssistantPanel open onClose={onClose} />
      </AssistantChatProvider>
    </WebSocketContext.Provider>,
    { preloadedState: signedIn() }
  );
  return { ...utils, onClose };
}

function PageWith({ part }: { part: PageContextPart }) {
  useAssistantPageContext(part);
  return null;
}

/** The panel on `/bills/b1` with that bill open, and the form fields of each chat request. */
function renderOnBill() {
  const sent: Array<FormDataEntryValue | null> = [];
  server.use(
    http.post(apiUrl('/businesses/biz-1/assistant/chat'), async ({ request }) => {
      sent.push((await request.formData()).get('pageContext'));
      return ok({ status: 'completed', conversationId: 'c1', message: 'Done.' });
    })
  );
  const utils = renderWithProviders(
    <AssistantPageContextProvider>
      <PageWith part={{ tab: 'payments', record: { type: 'bill', id: 'b1', label: 'INV/1' } }} />
      <AssistantChatProvider>
        <AssistantPanel open onClose={vi.fn()} />
      </AssistantChatProvider>
    </AssistantPageContextProvider>,
    { preloadedState: signedIn(), route: '/bills/b1' }
  );
  return { ...utils, sent };
}

const reply = (result: AssistantRunResult) =>
  http.post(apiUrl('/businesses/biz-1/assistant/chat'), () => ok(result));

const card = (
  title: string,
  extra: Partial<Extract<AssistantDisplayBlock, { type: 'card' }>> = {}
) => [{ type: 'card', title, fields: [], ...extra }] as AssistantDisplayBlock[];

/** A chat request that waits until `release()` is called. */
function gatedReply(result: AssistantRunResult) {
  let release: () => void = () => {};
  const gate = new Promise<void>(r => (release = r));
  server.use(
    http.post(apiUrl('/businesses/biz-1/assistant/chat'), async () => {
      await gate;
      return ok(result);
    })
  );
  return () => release();
}

async function ask(user: ReturnType<typeof renderPanel>['user'], text: string) {
  await user.type(screen.getByLabelText('Message the assistant'), text);
  await user.click(screen.getByRole('button', { name: 'Send' }));
}

// Globals the tests replace; restored after each test so nothing leaks into other files.
const originalMatchMedia = window.matchMedia;
const originalCreateObjectURL = URL.createObjectURL;
const originalRevokeObjectURL = URL.revokeObjectURL;
const originalMediaDevices = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices');

beforeEach(() => {
  server.use(http.get(apiUrl('/businesses'), () => ok([])));
  window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof matchMedia;
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.matchMedia = originalMatchMedia;
  URL.createObjectURL = originalCreateObjectURL;
  URL.revokeObjectURL = originalRevokeObjectURL;
  if (originalMediaDevices) {
    Object.defineProperty(navigator, 'mediaDevices', originalMediaDevices);
  } else {
    delete (navigator as { mediaDevices?: unknown }).mediaDevices;
  }
});

describe('AssistantPanel', () => {
  it('shows sentence-case chrome and suggestions when empty', () => {
    renderPanel();

    expect(screen.getByText('Assistant')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'New chat' })).toBeInTheDocument();
    expect(screen.getByText('Show me all overdue bills')).toBeInTheDocument();
  });

  it('closes from the header button', async () => {
    const { user, onClose } = renderPanel();

    await user.click(screen.getByRole('button', { name: 'Close assistant' }));

    expect(onClose).toHaveBeenCalledOnce();
  });

  it('sends a message and shows the assistant reply', async () => {
    server.use(
      reply({ status: 'completed', conversationId: 'c1', message: 'You have 3 overdue.' })
    );
    const { user } = renderPanel();

    await ask(user, 'overdue?');

    expect(await screen.findByText('You have 3 overdue.')).toBeInTheDocument();
    expect(screen.getByText('overdue?')).toBeInTheDocument();
  });

  it('shows the answer as plain chat text and keeps the bubble only for the user message', async () => {
    server.use(
      reply({ status: 'completed', conversationId: 'c1', message: 'You have 3 overdue.' })
    );
    const { user } = renderPanel();

    await ask(user, 'overdue?');

    const answer = (await screen.findByText('You have 3 overdue.')).closest('.answer');
    expect(answer).not.toBeNull();
    expect(answer!.classList.contains('message')).toBe(false);
    expect(screen.getByText('overdue?').closest('.message')?.classList.contains('user')).toBe(true);
  });

  it('sends a suggestion when clicked', async () => {
    server.use(reply({ status: 'completed', conversationId: 'c1', message: 'Here you go.' }));
    const { user } = renderPanel();

    await user.click(screen.getByText('Show me all overdue bills'));

    expect(await screen.findByText('Here you go.')).toBeInTheDocument();
  });

  describe('page context', () => {
    it('shows the open record on a chip and sends it with the message', async () => {
      const { user, sent } = renderOnBill();

      expect(screen.getByText('Bill INV/1 · Payments')).toBeInTheDocument();
      await ask(user, 'what is due?');

      await screen.findByText('Done.');
      expect(JSON.parse(String(sent[0]))).toEqual({
        path: '/bills/b1',
        tab: 'payments',
        record: { type: 'bill', id: 'b1', label: 'INV/1' },
      });
    });

    it('leaves the context out after the chip is removed', async () => {
      const { user, sent } = renderOnBill();

      await user.click(
        screen.getByRole('button', { name: "Don't send this page with the message" })
      );
      expect(screen.queryByText('Bill INV/1 · Payments')).not.toBeInTheDocument();
      await ask(user, 'hi');

      await screen.findByText('Done.');
      expect(sent).toEqual([null]);
    });

    it('sends no context and shows no chip outside the provider', async () => {
      server.use(reply({ status: 'completed', conversationId: 'c1', message: 'Sent.' }));
      const { user } = renderPanel();

      expect(
        screen.queryByRole('button', { name: "Don't send this page with the message" })
      ).toBeNull();
      await ask(user, 'hi');
      expect(await screen.findByText('Sent.')).toBeInTheDocument();
    });
  });

  it('sends on Enter but not Shift+Enter', async () => {
    server.use(reply({ status: 'completed', conversationId: 'c1', message: 'Sent.' }));
    const { user } = renderPanel();
    const box = screen.getByLabelText('Message the assistant');

    await user.type(box, 'hello{Shift>}{Enter}{/Shift}more');
    expect(screen.queryByText('Sent.')).not.toBeInTheDocument();
    await user.type(box, '{Enter}');

    expect(await screen.findByText('Sent.')).toBeInTheDocument();
  });

  it('shows an error result', async () => {
    server.use(reply({ status: 'error', conversationId: 'c1', error: 'Model unavailable' }));
    const { user } = renderPanel();

    await ask(user, 'hi');

    expect(await screen.findByText('Model unavailable')).toBeInTheDocument();
  });

  it('shows a request failure', async () => {
    server.use(
      http.post(apiUrl('/businesses/biz-1/assistant/chat'), () =>
        HttpResponse.json({ success: false, message: 'Boom' }, { status: 500 })
      )
    );
    const { user } = renderPanel();

    await ask(user, 'hi');

    expect(await screen.findByText('Boom')).toBeInTheDocument();
  });

  it('asks for confirmation and applies the approved result', async () => {
    let approved: unknown;
    server.use(
      reply({
        status: 'awaiting_confirmation',
        conversationId: 'c1',
        action: { summary: 'Create challan CH-1', calls: [] },
      }),
      http.post(apiUrl('/businesses/biz-1/assistant/confirm'), async ({ request }) => {
        approved = await request.json();
        return ok({ status: 'completed', conversationId: 'c1', message: 'Created.' });
      })
    );
    const { user } = renderPanel();

    await ask(user, 'make a challan');
    expect(await screen.findByText('Confirm action')).toBeInTheDocument();
    expect(screen.getByText('Create challan CH-1')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    expect(await screen.findByText('Created.')).toBeInTheDocument();
    expect(approved).toEqual({ conversationId: 'c1', approve: true, turnId: expect.any(String) });
  });

  it('declines a proposed action', async () => {
    let body: unknown;
    server.use(
      reply({
        status: 'awaiting_confirmation',
        conversationId: 'c1',
        action: { summary: 'Delete bill', calls: [] },
      }),
      http.post(apiUrl('/businesses/biz-1/assistant/confirm'), async ({ request }) => {
        body = await request.json();
        return ok({ status: 'completed', conversationId: 'c1', message: 'Cancelled.' });
      })
    );
    const { user } = renderPanel();

    await ask(user, 'delete');
    await user.click(await screen.findByRole('button', { name: 'Cancel' }));

    expect(await screen.findByText('Cancelled.')).toBeInTheDocument();
    expect(body).toEqual({ conversationId: 'c1', approve: false, turnId: expect.any(String) });
  });

  it('shows only the tool status while busy, then the answer from the result', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>(r => (release = r));
    server.use(
      http.post(apiUrl('/businesses/biz-1/assistant/chat'), async () => {
        await gate;
        return ok({ status: 'completed', conversationId: 'c1', message: 'Final.' });
      })
    );
    const { socket, emit } = makeSocket();
    const { user } = renderPanel({ socket });

    await ask(user, 'go');
    await screen.findByText('Thinking…');
    emit('assistant:tool', { conversationId: 'c1', name: 'search_bills', status: 'running' });
    expect(await screen.findByText('Working…')).toBeInTheDocument();
    // Live text is never rendered: the answer appears once, from the result
    emit('assistant:delta', { conversationId: 'c1', text: 'Partial text', step: 0 });
    expect(screen.queryByText('Partial text')).not.toBeInTheDocument();
    emit('assistant:error', { conversationId: 'c1', error: 'Stream hiccup' });
    expect(await screen.findByText('Stream hiccup')).toBeInTheDocument();
    release();

    expect(await screen.findByText('Final.')).toBeInTheDocument();
    expect(screen.queryByText('Working…')).not.toBeInTheDocument();
  });

  it('ignores socket events when idle and unsubscribes on unmount', () => {
    const { socket, emit } = makeSocket();
    const { unmount } = renderPanel({ socket });

    emit('assistant:tool', { conversationId: 'c1', status: 'running', label: 'Stray work…' });
    expect(screen.queryByText('Stray work…')).not.toBeInTheDocument();
    unmount();

    expect(socket.off).toHaveBeenCalledWith('assistant:tool', expect.any(Function));
    expect(socket.on).not.toHaveBeenCalledWith('assistant:delta', expect.any(Function));
  });

  it('starts a new chat, clearing messages', async () => {
    server.use(reply({ status: 'completed', conversationId: 'c1', message: 'Old answer.' }));
    const { user } = renderPanel();
    await ask(user, 'first');
    await screen.findByText('Old answer.');

    await user.click(screen.getByRole('button', { name: 'New chat' }));

    expect(screen.queryByText('Old answer.')).not.toBeInTheDocument();
    expect(screen.getByText('Show me all overdue bills')).toBeInTheDocument();
  });

  it('drops a reply still in flight when a new chat starts', async () => {
    const release = gatedReply({
      status: 'completed',
      conversationId: 'c-old',
      message: 'Late answer.',
      displays: [{ toolCallId: 't-old', toolName: 'get_party', display: card('Old card') }],
    });
    const { user } = renderPanel();
    await ask(user, 'slow');
    expect(screen.getByLabelText('Message the assistant')).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'New chat' }));
    expect(screen.getByLabelText('Message the assistant')).toBeEnabled();
    server.use(reply({ status: 'completed', conversationId: 'c-new', message: 'Fresh answer.' }));
    release();
    await new Promise(r => setTimeout(r, 20));

    expect(screen.queryByText('Late answer.')).not.toBeInTheDocument();
    expect(screen.queryByText('Old card')).not.toBeInTheDocument();
    await ask(user, 'fresh');
    expect(await screen.findByText('Fresh answer.')).toBeInTheDocument();
  });

  describe('photo attachments', () => {
    beforeEach(() => {
      let n = 0;
      URL.createObjectURL = vi.fn(() => `blob:preview-${n++}`);
      URL.revokeObjectURL = vi.fn();
    });

    const pick = (...names: string[]) => {
      const input = document.querySelector('input[type="file"]') as HTMLInputElement;
      const files = names.map(n => new File(['x'], n, { type: 'image/png' }));
      fireEvent.change(input, { target: { files } });
    };

    it('stages, removes and sends images', async () => {
      server.use(reply({ status: 'completed', conversationId: 'c1', message: 'Got it.' }));
      const { user } = renderPanel();

      pick('a.png', 'b.png');
      expect(screen.getAllByAltText('pending attachment')).toHaveLength(2);
      await user.click(screen.getAllByRole('button', { name: 'Remove attachment' })[0]);
      expect(screen.getAllByAltText('pending attachment')).toHaveLength(1);
      await user.click(screen.getByRole('button', { name: 'Send' }));

      expect(await screen.findByText('Got it.')).toBeInTheDocument();
      expect(screen.getByAltText('attachment')).toBeInTheDocument();
    });

    it('shows the photos being prepared, then uploaded, then the usual status', async () => {
      let shrunk!: () => void;
      let open!: () => void;
      upload.shrinkGate = new Promise<void>(resolve => (shrunk = resolve));
      upload.gate = new Promise<void>(resolve => (open = resolve));
      server.use(reply({ status: 'completed', conversationId: 'c1', message: 'Scanned.' }));
      const { user } = renderPanel();

      pick('a.png', 'b.png');
      await user.click(screen.getByRole('button', { name: 'Send' }));

      expect(await screen.findByText(/Preparing photos/)).toHaveTextContent('Preparing photos 1/2');
      expect(screen.getByRole('progressbar', { name: 'Preparing photos' })).toHaveAttribute(
        'aria-valuenow',
        '1'
      );
      act(() => shrunk());

      expect(await screen.findByText(/Uploading photos/)).toHaveTextContent('Uploading photos 50%');
      expect(screen.getByRole('progressbar', { name: 'Uploading photos' })).toHaveAttribute(
        'aria-valuenow',
        '50'
      );
      act(() => open());

      expect(await screen.findByText('Scanned.')).toBeInTheDocument();
      expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
      upload.gate = Promise.resolve();
      upload.shrinkGate = Promise.resolve();
    });

    it('caps attachments at thirty and clears them on new chat', async () => {
      const { user } = renderPanel();

      pick(...Array.from({ length: 31 }, (_, i) => `${i}.png`));
      expect(screen.getAllByAltText('pending attachment')).toHaveLength(30);
      expect(screen.getByRole('button', { name: 'Attach photo' })).toBeDisabled();
      await user.click(screen.getByRole('button', { name: 'New chat' }));

      expect(screen.queryByAltText('pending attachment')).not.toBeInTheDocument();
    });

    it('opens the file picker from the attach button and ignores an empty pick', async () => {
      const { user } = renderPanel();
      const input = document.querySelector('input[type="file"]') as HTMLInputElement;
      const click = vi.spyOn(input, 'click');

      await user.click(screen.getByRole('button', { name: 'Attach photo' }));
      fireEvent.change(input, { target: { files: [] } });

      expect(click).toHaveBeenCalled();
      expect(screen.queryByAltText('pending attachment')).not.toBeInTheDocument();
    });
  });

  describe('voice input', () => {
    class FakeRecorder {
      static last: FakeRecorder | null = null;
      mimeType = 'audio/webm';
      ondataavailable: ((e: { data: Blob }) => void) | null = null;
      onstop: (() => Promise<void>) | null = null;
      constructor() {
        FakeRecorder.last = this;
      }
      start() {}
      stop() {
        this.ondataavailable?.({ data: new Blob(['audio']) });
        void this.onstop?.();
      }
    }

    beforeEach(() => {
      vi.stubGlobal('MediaRecorder', FakeRecorder);
      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: {
          getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [{ stop: vi.fn() }] }),
        },
      });
    });

    it('records, transcribes and fills the message box', async () => {
      server.use(
        http.post(apiUrl('/businesses/biz-1/assistant/transcribe'), () =>
          ok({ text: 'show overdue bills' })
        )
      );
      const { user } = renderPanel();

      await user.click(screen.getByRole('button', { name: 'Record voice' }));
      await user.click(await screen.findByRole('button', { name: 'Stop recording' }));

      await waitFor(() =>
        expect(screen.getByLabelText('Message the assistant')).toHaveValue('show overdue bills')
      );
    });

    it('shows plain-language recording guidance without a glyph', async () => {
      const { user } = renderPanel();

      await user.click(screen.getByRole('button', { name: 'Record voice' }));

      const input = await screen.findByLabelText('Message the assistant');
      expect(input).toHaveAttribute('placeholder', expect.stringContaining('Tap stop to end'));
      expect(input.getAttribute('placeholder')).not.toContain('■');
    });

    it('reports a transcription failure', async () => {
      server.use(
        http.post(apiUrl('/businesses/biz-1/assistant/transcribe'), () =>
          HttpResponse.json({ success: false, message: 'No speech' }, { status: 422 })
        )
      );
      const { user } = renderPanel();

      await user.click(screen.getByRole('button', { name: 'Record voice' }));
      await user.click(await screen.findByRole('button', { name: 'Stop recording' }));

      expect(await screen.findByText('No speech')).toBeInTheDocument();
    });

    it('explains when microphone access is blocked', async () => {
      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: { getUserMedia: vi.fn().mockRejectedValue(new Error('denied')) },
      });
      const { user } = renderPanel();

      await user.click(screen.getByRole('button', { name: 'Record voice' }));

      expect(
        await screen.findByText(
          'Microphone access was blocked. Allow mic access to use voice input.'
        )
      ).toBeInTheDocument();
    });

    it('stops an active recording when starting a new chat', async () => {
      const { user } = renderPanel();

      await user.click(screen.getByRole('button', { name: 'Record voice' }));
      await screen.findByRole('button', { name: 'Stop recording' });
      await user.click(screen.getByRole('button', { name: 'New chat' }));

      expect(screen.getByRole('button', { name: 'Record voice' })).toBeInTheDocument();
    });
  });
  describe('rich parts', () => {
    it('renders a turn once from its result: no live text or cards while it runs', async () => {
      const release = gatedReply({
        status: 'completed',
        conversationId: 'c1',
        message: 'Final.',
        displays: [{ toolCallId: 't1', toolName: 'get_party', display: card('Acme') }],
      });
      const { socket, emit } = makeSocket();
      const { user } = renderPanel({ socket });

      await ask(user, 'go');
      emit('assistant:delta', { conversationId: 'c1', text: 'Let me check.', step: 0 });
      emit('assistant:display', {
        conversationId: 'c1',
        toolCallId: 't1',
        toolName: 'get_party',
        display: card('Acme'),
      });
      expect(screen.queryByText('Let me check.')).not.toBeInTheDocument();
      expect(screen.queryByText('Acme')).not.toBeInTheDocument();
      release();

      expect(await screen.findByText('Final.')).toBeInTheDocument();
      expect(screen.getAllByText('Acme')).toHaveLength(1);
      expect(screen.queryByText('Let me check.')).not.toBeInTheDocument();
    });

    it('ignores socket events for another conversation during a busy turn', async () => {
      server.use(reply({ status: 'completed', conversationId: 'c1', message: 'First.' }));
      const { socket, emit } = makeSocket();
      const { user } = renderPanel({ socket });
      await ask(user, 'one');
      await screen.findByText('First.');
      const release = gatedReply({ status: 'completed', conversationId: 'c1', message: 'Second.' });

      await ask(user, 'two');
      emit('assistant:tool', { conversationId: 'other', status: 'running', label: 'Other tab…' });
      emit('assistant:tool', { conversationId: 'c1', status: 'running', label: 'Ours…' });

      expect(await screen.findByText('Ours…')).toBeInTheDocument();
      expect(screen.queryByText('Other tab…')).not.toBeInTheDocument();
      release();
      await screen.findByText('Second.');
    });

    it("ignores another tab's events on a first turn by turnId", async () => {
      let release: () => void = () => {};
      const gate = new Promise<void>(r => (release = r));
      let sentTurnId: string | undefined;
      server.use(
        http.post(apiUrl('/businesses/biz-1/assistant/chat'), async ({ request }) => {
          sentTurnId = String((await request.formData()).get('turnId'));
          await gate;
          return ok({ status: 'completed', conversationId: 'c1', message: 'Done.' });
        })
      );
      const { socket, emit } = makeSocket();
      const { user } = renderPanel({ socket });

      await ask(user, 'one');
      await waitFor(() => expect(sentTurnId).toMatch(/^[A-Za-z0-9_-]{1,64}$/));
      emit('assistant:error', {
        conversationId: 'other',
        turnId: 'another-tab',
        error: 'Other tab failed',
      });
      emit('assistant:tool', {
        conversationId: 'c1',
        turnId: sentTurnId,
        status: 'running',
        label: 'Ours…',
      });

      expect(await screen.findByText('Ours…')).toBeInTheDocument();
      expect(screen.queryByText('Other tab failed')).not.toBeInTheDocument();
      release();
      await screen.findByText('Done.');
    });

    it('status line shows tool label', async () => {
      const release = gatedReply({ status: 'completed', conversationId: 'c1', message: 'Ok.' });
      const { socket, emit } = makeSocket();
      const { user } = renderPanel({ socket });

      await ask(user, 'ledger');
      emit('assistant:tool', {
        conversationId: 'c1',
        name: 'get_party_ledger',
        status: 'running',
        label: 'Checking the ledger…',
      });

      expect(await screen.findByText('Checking the ledger…')).toBeInTheDocument();
      release();
      await screen.findByText('Ok.');
    });

    it('renders displays from HTTP result when socket delivered none', async () => {
      server.use(
        reply({
          status: 'completed',
          conversationId: 'c1',
          message: 'Here.',
          displays: [{ toolCallId: 't1', toolName: 'get_party', display: card('Acme') }],
        })
      );
      const { user } = renderPanel();

      await ask(user, 'acme');

      expect(await screen.findByText('Acme')).toBeInTheDocument();
      expect(screen.getByText('Here.')).toBeInTheDocument();
    });

    it('keeps displays from an error result and shows the error', async () => {
      server.use(
        reply({
          status: 'error',
          conversationId: 'c1',
          error: 'Tool failed',
          displays: [{ toolCallId: 't1', toolName: 'x', display: card('Partial') }],
        })
      );
      const { user } = renderPanel();

      await ask(user, 'x');

      expect(await screen.findByText('Tool failed')).toBeInTheDocument();
      expect(screen.getByText('Partial')).toBeInTheDocument();
    });

    it('clicking a row action runs the tool and appends its card', async () => {
      let body: unknown;
      server.use(
        reply({
          status: 'completed',
          conversationId: 'c1',
          message: '',
          displays: [
            {
              toolCallId: 't1',
              toolName: 'search_parties',
              display: [
                {
                  type: 'table',
                  columns: [{ key: 'name', label: 'Party', kind: 'text' }],
                  rows: [
                    {
                      cells: { name: 'Acme' },
                      actions: [
                        {
                          kind: 'tool',
                          label: 'Ledger',
                          tool: 'get_party_ledger',
                          input: { partyId: 'p1' },
                        },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        }),
        http.post(apiUrl('/businesses/biz-1/assistant/action'), async ({ request }) => {
          body = await request.json();
          return ok({
            status: 'completed',
            conversationId: 'c1',
            message: '',
            displays: [
              { toolCallId: 't2', toolName: 'get_party_ledger', display: card('Acme ledger') },
            ],
          });
        })
      );
      const { user } = renderPanel();

      await ask(user, 'parties');
      await user.click((await screen.findAllByRole('button', { name: 'Ledger' }))[0]);

      expect(await screen.findByText('Acme ledger')).toBeInTheDocument();
      await waitFor(() =>
        expect(body).toEqual({
          conversationId: 'c1',
          tool: 'get_party_ledger',
          input: { partyId: 'p1' },
          turnId: expect.any(String),
        })
      );
    });

    it('busy error 409 shows a notice', async () => {
      server.use(
        reply({
          status: 'completed',
          conversationId: 'c1',
          message: 'Found.',
          displays: [
            {
              toolCallId: 't1',
              toolName: 'get_bill',
              display: card('Bill', {
                actions: [{ kind: 'tool', label: 'Mark as sent', tool: 'update_bill', input: {} }],
              }),
            },
          ],
        }),
        http.post(apiUrl('/businesses/biz-1/assistant/action'), () =>
          HttpResponse.json(
            {
              success: false,
              error: { code: 'ASSISTANT_BUSY', message: 'The assistant is still working.' },
            },
            { status: 409 }
          )
        )
      );
      const { user } = renderPanel();

      await ask(user, 'bill');
      await user.click(await screen.findByRole('button', { name: 'Mark as sent' }));

      expect(await screen.findByRole('alert')).toHaveTextContent('The assistant is still working.');
    });

    it('write result invalidates Party tags', async () => {
      const invalidate = vi.spyOn(baseApi.util, 'invalidateTags');
      server.use(
        reply({
          status: 'completed',
          conversationId: 'c1',
          message: 'Saved.',
          invalidate: ['Party', 'NotATag'],
        })
      );
      const { user } = renderPanel();

      await ask(user, 'save');
      await screen.findByText('Saved.');

      expect(invalidate).toHaveBeenCalledWith(['Party', 'AuditLog']);
      invalidate.mockRestore();
    });

    it('downloads a PDF from a card button', async () => {
      const fetched: string[] = [];
      server.use(
        reply({
          status: 'completed',
          conversationId: 'c1',
          message: '',
          displays: [
            {
              toolCallId: 't1',
              toolName: 'get_bill',
              display: card('Bill', {
                actions: [
                  { kind: 'download', label: 'PDF', entity: 'bill', id: 'b1', fileName: 'b.pdf' },
                  {
                    kind: 'download',
                    label: 'Challan PDF',
                    entity: 'challan',
                    id: 'ch1',
                    fileName: 'c.pdf',
                  },
                  {
                    kind: 'download',
                    label: 'Quote PDF',
                    entity: 'quotation',
                    id: 'q1',
                    fileName: 'q.pdf',
                  },
                ],
              }),
            },
          ],
        }),
        http.get(apiUrl('/businesses/biz-1/bills/b1/pdf'), () => {
          fetched.push('bill');
          return new HttpResponse('pdf', { headers: { 'Content-Type': 'application/pdf' } });
        }),
        http.get(apiUrl('/businesses/biz-1/quotations/q1/pdf'), () => {
          fetched.push('quotation');
          return new HttpResponse('pdf', { headers: { 'Content-Type': 'application/pdf' } });
        }),
        http.get(apiUrl('/businesses/biz-1/challans/ch1/pdf'), () =>
          HttpResponse.json({ success: false, message: 'No PDF' }, { status: 404 })
        )
      );
      URL.createObjectURL = vi.fn(() => 'blob:x');
      URL.revokeObjectURL = vi.fn();
      const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
      const { user } = renderPanel();

      await ask(user, 'bill');
      await user.click(await screen.findByRole('button', { name: 'PDF' }));
      await waitFor(() => expect(click).toHaveBeenCalled());
      expect(fetched).toEqual(['bill']);
      await user.click(screen.getByRole('button', { name: 'Quote PDF' }));
      await waitFor(() => expect(fetched).toEqual(['bill', 'quotation']));
      await user.click(screen.getByRole('button', { name: 'Challan PDF' }));

      expect(await screen.findByText('No PDF')).toBeInTheDocument();
      click.mockRestore();
    });

    it('confirms from the confirm card and shows the outcome', async () => {
      server.use(
        reply({
          status: 'awaiting_confirmation',
          conversationId: 'c1',
          action: {
            summary: 'raw',
            calls: [],
            confirm: {
              type: 'confirm',
              title: 'Mark bill as sent',
              fields: [{ label: 'Bill', value: { kind: 'text', value: 'INV-1' } }],
              toolCallIds: ['t9'],
            },
          },
        }),
        http.post(apiUrl('/businesses/biz-1/assistant/confirm'), () =>
          ok({
            status: 'completed',
            conversationId: 'c1',
            message: '',
            invalidate: ['Bill'],
          })
        )
      );
      const { user } = renderPanel();

      await ask(user, 'send it');
      expect(await screen.findByText('Mark bill as sent')).toBeInTheDocument();
      expect(screen.getByLabelText('Message the assistant')).toBeDisabled();
      await user.click(screen.getByRole('button', { name: 'Confirm' }));

      expect(await screen.findByText('Confirmed')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Confirm' })).not.toBeInTheDocument();
      expect(screen.getByLabelText('Message the assistant')).not.toBeDisabled();
    });

    const itemsDraftAction = {
      summary: 'Update challan items',
      calls: [],
      draft: {
        type: 'draft' as const,
        form: 'challanItems' as const,
        toolName: 'update_challan_items',
        toolCallId: 't7',
        values: {
          challanId: 'ch1',
          challanNumber: 'DC/0007',
          items: [{ itemId: 'i1', itemName: 'Prop 2x2', quantity: 9 }],
        },
      },
    };

    it('a draft form saves the edited values as the confirm override', async () => {
      let body: Record<string, unknown> = {};
      server.use(
        reply({ status: 'awaiting_confirmation', conversationId: 'c1', action: itemsDraftAction }),
        http.post(apiUrl('/businesses/biz-1/assistant/confirm'), async ({ request }) => {
          body = (await request.json()) as Record<string, unknown>;
          return ok({
            status: 'completed',
            conversationId: 'c1',
            message: '',
            invalidate: ['Challan'],
          });
        })
      );
      const { user } = renderPanel();

      await ask(user, 'make it 6');
      const qty = await screen.findByLabelText('Quantity of Prop 2x2');
      await user.clear(qty);
      await user.type(qty, '6');
      await user.type(screen.getByLabelText('Reason'), 'Recount');
      await user.click(screen.getByRole('button', { name: 'Save items' }));

      expect(await screen.findByText('Confirmed')).toBeInTheDocument();
      expect(body).toMatchObject({
        approve: true,
        overrides: {
          t7: {
            challanId: 'ch1',
            items: [{ itemId: 'i1', itemName: 'Prop 2x2', quantity: 6 }],
            reason: 'Recount',
          },
        },
      });
    });

    it('a refused draft save shows the message and keeps the edited form', async () => {
      server.use(
        reply({ status: 'awaiting_confirmation', conversationId: 'c1', action: itemsDraftAction }),
        http.post(apiUrl('/businesses/biz-1/assistant/confirm'), () =>
          HttpResponse.json(
            { success: false, error: { code: 'VALIDATION_ERROR', message: 'Ask the user why' } },
            { status: 400 }
          )
        )
      );
      const { user } = renderPanel();

      await ask(user, 'make it 6');
      const qty = await screen.findByLabelText('Quantity of Prop 2x2');
      await user.clear(qty);
      await user.type(qty, '6');
      await user.click(screen.getByRole('button', { name: 'Save items' }));

      expect(await screen.findByText('Ask the user why')).toBeInTheDocument();
      expect(screen.getByLabelText('Quantity of Prop 2x2')).toHaveValue('6');
      expect(screen.getByRole('button', { name: 'Save items' })).toBeEnabled();
    });

    it('cancelling a draft declines the write', async () => {
      let body: Record<string, unknown> = {};
      server.use(
        reply({ status: 'awaiting_confirmation', conversationId: 'c1', action: itemsDraftAction }),
        http.post(apiUrl('/businesses/biz-1/assistant/confirm'), async ({ request }) => {
          body = (await request.json()) as Record<string, unknown>;
          return ok({ status: 'completed', conversationId: 'c1', message: 'Left as is.' });
        })
      );
      const { user } = renderPanel();

      await ask(user, 'make it 6');
      await user.click(await screen.findByRole('button', { name: 'Cancel' }));

      expect(await screen.findByText('Cancelled')).toBeInTheDocument();
      expect(body).toMatchObject({ approve: false });
      expect(body.overrides).toBeUndefined();
    });

    it('keeps the confirm card actionable when the confirm request fails', async () => {
      server.use(
        reply({
          status: 'awaiting_confirmation',
          conversationId: 'c1',
          action: { summary: 'Delete bill', calls: [] },
        }),
        http.post(apiUrl('/businesses/biz-1/assistant/confirm'), () =>
          HttpResponse.json({ success: false, message: 'Network' }, { status: 500 })
        )
      );
      const { user } = renderPanel();

      await ask(user, 'delete');
      await user.click(await screen.findByRole('button', { name: 'Confirm' }));

      expect(await screen.findByText('Network')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Confirm' })).toBeEnabled();
    });

    it('closes the panel after following a link on a phone', async () => {
      window.matchMedia = vi
        .fn()
        .mockReturnValue({ matches: true }) as unknown as typeof matchMedia;
      server.use(
        reply({
          status: 'completed',
          conversationId: 'c1',
          message: '',
          displays: [
            {
              toolCallId: 't1',
              toolName: 'get_party',
              display: card('Acme', { link: { label: 'Open party', to: '/parties/p1' } }),
            },
          ],
        })
      );
      const { user, onClose } = renderPanel();

      await ask(user, 'acme');
      await user.click(await screen.findByRole('link', { name: 'Open party' }));

      expect(onClose).toHaveBeenCalled();
    });

    it('a confirmed write that fails shows Failed, not Confirmed', async () => {
      server.use(
        reply({
          status: 'awaiting_confirmation',
          conversationId: 'c1',
          action: { summary: 'Delete bill', calls: [] },
        }),
        http.post(apiUrl('/businesses/biz-1/assistant/confirm'), () =>
          ok({ status: 'error', conversationId: 'c1', error: 'Bill is locked' })
        )
      );
      const { user } = renderPanel();

      await ask(user, 'delete');
      await user.click(await screen.findByRole('button', { name: 'Confirm' }));

      expect(await screen.findByText('Bill is locked')).toBeInTheDocument();
      expect(screen.getByText('Failed')).toBeInTheDocument();
      expect(screen.queryByText('Confirmed')).not.toBeInTheDocument();
    });

    it('a confirmed write that saved before an error still reads Confirmed', async () => {
      server.use(
        reply({
          status: 'awaiting_confirmation',
          conversationId: 'c1',
          action: { summary: 'Create party', calls: [] },
        }),
        http.post(apiUrl('/businesses/biz-1/assistant/confirm'), () =>
          ok({
            status: 'error',
            conversationId: 'c1',
            error: 'Reply failed',
            invalidate: ['Party'],
          })
        )
      );
      const { user } = renderPanel();

      await ask(user, 'create');
      await user.click(await screen.findByRole('button', { name: 'Confirm' }));

      expect(await screen.findByText('Reply failed')).toBeInTheDocument();
      expect(screen.getByText('Confirmed')).toBeInTheDocument();
    });

    it('renders the answer as markdown', async () => {
      server.use(reply({ status: 'completed', conversationId: 'c1', message: '**Bold** answer' }));
      const { user, container } = renderPanel();

      await ask(user, 'go');

      await waitFor(() => expect(container.querySelector('strong')?.textContent).toBe('Bold'));
      expect(screen.queryByText(/\*\*/)).not.toBeInTheDocument();
    });

    it('a button write asks to confirm, then shows the outcome', async () => {
      let confirmed: unknown;
      server.use(
        reply({
          status: 'completed',
          conversationId: 'c1',
          message: '',
          displays: [
            {
              toolCallId: 't1',
              toolName: 'get_bill',
              display: card('INV-1', {
                actions: [
                  { kind: 'tool', label: 'Mark as sent', tool: 'update_bill', input: { id: 'b1' } },
                  { kind: 'download', label: 'PDF', entity: 'bill', id: 'b1', fileName: 'b.pdf' },
                ],
              }),
            },
          ],
        }),
        http.post(apiUrl('/businesses/biz-1/assistant/action'), () =>
          ok({
            status: 'awaiting_confirmation',
            conversationId: 'c1',
            action: {
              summary: 'raw',
              calls: [],
              confirm: {
                type: 'confirm',
                title: 'Mark INV-1 as sent',
                fields: [],
                toolCallIds: ['t2'],
              },
            },
          })
        ),
        http.post(apiUrl('/businesses/biz-1/assistant/confirm'), async ({ request }) => {
          confirmed = await request.json();
          return ok({
            status: 'completed',
            conversationId: 'c1',
            message: 'Marked as sent.',
            invalidate: ['Bill'],
          });
        })
      );
      const { user } = renderPanel();

      await ask(user, 'bill');
      await user.click(await screen.findByRole('button', { name: 'Mark as sent' }));
      expect(await screen.findByText('Mark INV-1 as sent')).toBeInTheDocument();
      // While the write waits for an answer, tool buttons wait; the download does not.
      expect(screen.getByRole('button', { name: 'Mark as sent' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'PDF' })).toBeEnabled();
      await user.click(screen.getByRole('button', { name: 'Confirm' }));

      expect(await screen.findByText('Marked as sent.')).toBeInTheDocument();
      expect(screen.getByText('Confirmed')).toBeInTheDocument();
      expect(confirmed).toEqual({
        conversationId: 'c1',
        approve: true,
        turnId: expect.any(String),
      });
      expect(screen.getByRole('button', { name: 'Mark as sent' })).toBeEnabled();
    });
  });

  it('starts a new conversation when the business changes', async () => {
    const bodies: unknown[] = [];
    server.use(
      reply({ status: 'completed', conversationId: 'c1', message: 'Biz one answer.' }),
      http.post(apiUrl('/businesses/biz-2/assistant/chat'), async ({ request }) => {
        bodies.push(Object.fromEntries((await request.formData()).entries()));
        return ok({ status: 'completed', conversationId: 'c2', message: 'Biz two answer.' });
      })
    );
    const { user, store } = renderPanel();
    await ask(user, 'first');
    await screen.findByText('Biz one answer.');

    act(() => {
      store.dispatch(setCurrentBusiness('biz-2'));
    });

    expect(screen.queryByText('Biz one answer.')).not.toBeInTheDocument();
    expect(screen.getByText('Show me all overdue bills')).toBeInTheDocument();
    await ask(user, 'second');
    expect(await screen.findByText('Biz two answer.')).toBeInTheDocument();
    expect(bodies[0]).not.toHaveProperty('conversationId');
  });
});

describe('AssistantPanel width', () => {
  beforeEach(() => localStorage.removeItem('bpm.assistantPanel.width'));

  it('panel has a resize handle labelled "Resize assistant"', () => {
    renderPanel();
    expect(screen.getByRole('separator', { name: 'Resize assistant' })).toHaveAttribute(
      'aria-valuenow',
      '400'
    );
  });

  it('keyboard resize saves bpm.assistantPanel.width and sets the width variable', () => {
    renderPanel();
    const handle = screen.getByRole('separator', { name: 'Resize assistant' });
    fireEvent.keyDown(handle, { key: 'ArrowLeft' });
    expect(localStorage.getItem('bpm.assistantPanel.width')).toBe('416');
    const panel = screen.getByRole('complementary', { name: 'AI assistant' });
    expect(panel.style.getPropertyValue('--assistant-panel-w')).toBe('416px');
  });

  it('restores a saved width', () => {
    localStorage.setItem('bpm.assistantPanel.width', '520');
    renderPanel();
    expect(screen.getByRole('separator', { name: 'Resize assistant' })).toHaveAttribute(
      'aria-valuenow',
      '520'
    );
  });
});
