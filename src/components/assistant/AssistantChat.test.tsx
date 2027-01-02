import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { Route, Routes } from 'react-router-dom';
import AssistantChat from './AssistantChat';
import AssistantChatProvider from './AssistantChatProvider';
import { useAssistantChat } from './assistantChatContext';
import { renderWithProviders, signedIn } from '../../test/render';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';
import type { AssistantRunResult } from '../../types';

if (!Element.prototype.scrollTo) Element.prototype.scrollTo = () => {};

const reply = (result: AssistantRunResult) =>
  http.post(apiUrl('/businesses/biz-1/assistant/chat'), () => ok(result));

function renderChat(props: Partial<Parameters<typeof AssistantChat>[0]> = {}) {
  return renderWithProviders(
    <AssistantChatProvider>
      <Routes>
        <Route path="/" element={<AssistantChat variant="panel" {...props} />} />
        <Route path="/bills/:id" element={<p>Bill page</p>} />
      </Routes>
    </AssistantChatProvider>,
    { preloadedState: signedIn(), route: '/' }
  );
}

async function ask(text: string) {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Message the assistant'), text);
  await user.click(screen.getByRole('button', { name: 'Send' }));
  return user;
}

describe('AssistantChat', () => {
  it('onAppLink receives in-app link clicks', async () => {
    server.use(
      reply({
        status: 'completed',
        conversationId: 'c1',
        message: 'See [INV/1](/bills/abc).',
        displays: [],
        invalidate: [],
      })
    );
    const onAppLink = vi.fn();
    renderChat({ onAppLink });
    const user = await ask('show bill');
    await user.click(await screen.findByRole('link', { name: 'INV/1' }));
    expect(onAppLink).toHaveBeenCalledWith('/bills/abc');
    expect(screen.queryByText('Bill page')).not.toBeInTheDocument();
  });

  it('the assistant waves in an empty chat; the coins roll while it works', async () => {
    let answer = () => {};
    const answered = new Promise<void>(resolve => (answer = resolve));
    server.use(
      http.post(apiUrl('/businesses/biz-1/assistant/chat'), async () => {
        await answered;
        return ok({
          status: 'completed',
          conversationId: 'c1',
          message: 'Done.',
          displays: [],
          invalidate: [],
        });
      })
    );
    const { container } = renderChat();
    expect(container.querySelector('[data-mood="wave"]')).toBeInTheDocument();
    await ask('hello');
    const working = await screen.findByText('Thinking…');
    expect(working.querySelector('svg')).toBeInTheDocument();
    expect(working.querySelector('[data-mood]')).not.toBeInTheDocument();
    expect(container.querySelector('[data-mood="wave"]')).not.toBeInTheDocument();
    answer();
    expect(await screen.findByText('Done.')).toBeInTheDocument();
    expect(container.querySelector('[data-mood]')).not.toBeInTheDocument();
  });

  it('follows in-app links in the app without onAppLink', async () => {
    server.use(
      reply({
        status: 'completed',
        conversationId: 'c1',
        message: 'See [INV/1](/bills/abc).',
        displays: [],
        invalidate: [],
      })
    );
    renderChat();
    const user = await ask('show bill');
    await user.click(await screen.findByRole('link', { name: 'INV/1' }));
    expect(await screen.findByText('Bill page')).toBeInTheDocument();
  });

  it('external links are not intercepted', async () => {
    server.use(
      reply({
        status: 'completed',
        conversationId: 'c1',
        message: 'Read [the guide](https://billpromax.com/docs/bills).',
        displays: [],
        invalidate: [],
      })
    );
    const onAppLink = vi.fn();
    renderChat({ onAppLink });
    const user = await ask('help');
    const link = await screen.findByRole('link', { name: 'the guide' });
    expect(link).toHaveAttribute('target', '_blank');
    await user.click(link);
    expect(onAppLink).not.toHaveBeenCalled();
  });

  it('shows many record cards as one compact list that opens and links', async () => {
    const challan = (n: number): NonNullable<AssistantRunResult['displays']>[number] => ({
      toolCallId: `t${n}`,
      toolName: 'update_challan_details',
      display: [
        {
          type: 'card',
          title: 'Return challan',
          subtitle: `Party ${n}`,
          status: { entity: 'challan', value: 'confirmed' },
          fields: [
            { label: 'Challan', value: { kind: 'docNumber', value: `R-${n}` } },
            { label: 'Cartage', value: { kind: 'money', value: 800 } },
          ],
          link: { label: 'Open challan', to: `/challans/c${n}` },
        },
      ],
    });
    server.use(
      reply({
        status: 'completed',
        conversationId: 'c1',
        message: 'All updated.',
        displays: Array.from({ length: 22 }, (_, i) => challan(i + 1)),
        invalidate: [],
      })
    );
    const onAppLink = vi.fn();
    renderChat({ onAppLink });
    const user = await ask('set cartage');

    expect(await screen.findByText('Return challan (22)')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(5);
    const row = within(screen.getAllByRole('listitem')[1]);
    await user.click(row.getByText('Party 2', { selector: 'summary *' }));
    expect(row.getByText('Cartage')).toBeVisible();
    await user.click(row.getByRole('link', { name: 'Open' }));
    expect(onAppLink).toHaveBeenCalledWith('/challans/c2');
    await user.click(screen.getByRole('button', { name: 'Show all 22' }));
    expect(screen.getAllByRole('listitem')).toHaveLength(22);
  });

  it('keeps a single record as its full card', async () => {
    server.use(
      reply({
        status: 'completed',
        conversationId: 'c1',
        message: 'Done.',
        displays: [
          {
            toolCallId: 't1',
            toolName: 'get_party',
            display: [{ type: 'card', title: 'Mehta Builders', fields: [] }],
          },
        ],
        invalidate: [],
      })
    );
    renderChat();
    await ask('show mehta');
    expect(await screen.findByText('Mehta Builders')).toBeInTheDocument();
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
  });

  it('stage variant adds stage class', () => {
    const { container } = renderWithProviders(
      <AssistantChatProvider>
        <AssistantChat variant="stage" />
      </AssistantChatProvider>,
      { preloadedState: signedIn() }
    );
    expect(container.querySelector('.stage')).toBeInTheDocument();
  });

  it('newChat from the context clears the chat', async () => {
    server.use(
      reply({
        status: 'completed',
        conversationId: 'c1',
        message: 'Hello.',
        displays: [],
        invalidate: [],
      })
    );
    function NewChat() {
      const { newChat } = useAssistantChat();
      return (
        <button type="button" onClick={newChat}>
          Fresh
        </button>
      );
    }
    renderWithProviders(
      <AssistantChatProvider>
        <NewChat />
        <AssistantChat variant="panel" />
      </AssistantChatProvider>,
      { preloadedState: signedIn() }
    );
    const user = await ask('hi');
    expect(await screen.findByText('Hello.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Fresh' }));
    await waitFor(() => expect(screen.queryByText('Hello.')).not.toBeInTheDocument());
  });

  it('calls onInvalidate with the tags of a write', async () => {
    server.use(
      reply({
        status: 'completed',
        conversationId: 'c1',
        message: 'Saved.',
        displays: [],
        invalidate: ['Payment'],
      })
    );
    const onInvalidate = vi.fn();
    renderWithProviders(
      <AssistantChatProvider onInvalidate={onInvalidate}>
        <AssistantChat variant="panel" />
      </AssistantChatProvider>,
      { preloadedState: signedIn() }
    );
    await ask('pay');
    await waitFor(() => expect(onInvalidate).toHaveBeenCalledWith(['Payment', 'AuditLog']));
  });

  it('sends the page context override', async () => {
    const sent: Array<FormDataEntryValue | null> = [];
    server.use(
      http.post(apiUrl('/businesses/biz-1/assistant/chat'), async ({ request }) => {
        sent.push((await request.formData()).get('pageContext'));
        return ok({ status: 'completed', conversationId: 'c1', message: 'Ok.' });
      })
    );
    const ctx = { path: '/bills/b1', record: { type: 'bill' as const, id: 'b1', label: 'INV/9' } };
    renderWithProviders(
      <AssistantChatProvider pageContextOverride={ctx}>
        <AssistantChat variant="panel" />
      </AssistantChatProvider>,
      { preloadedState: signedIn() }
    );
    expect(screen.getByText('Bill INV/9')).toBeInTheDocument();
    await ask('this one');
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(JSON.parse(String(sent[0]))).toEqual(ctx);
  });
});
