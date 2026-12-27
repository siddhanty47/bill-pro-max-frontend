import { describe, expect, it } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import AssistantChat from './AssistantChat';
import AssistantChatProvider from './AssistantChatProvider';
import { useAssistantChat } from './assistantChatContext';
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
    // the input waits for the confirm, as in a live turn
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

  it('loadConversation ignored while busy', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>(r => (release = r));
    let loads = 0;
    server.use(
      http.post(apiUrl('/businesses/biz-1/assistant/chat'), async () => {
        await gate;
        return ok({ status: 'completed', conversationId: 'c1', message: 'Live.' });
      }),
      http.get(apiUrl('/businesses/biz-1/assistant/conversations/c9'), () => {
        loads += 1;
        return ok(stored);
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
    await user.type(screen.getByLabelText('Message the assistant'), 'hi');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    await user.click(screen.getByRole('button', { name: 'Open c9' }));
    release();
    expect(await screen.findByText('Live.')).toBeInTheDocument();
    expect(loads).toBe(0);
  });
});
