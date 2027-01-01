import { describe, expect, it, vi } from 'vitest';
import { waitFor } from '@testing-library/react';
import { http } from 'msw';
import { useLocation } from 'react-router-dom';
import { ChatContext, type AssistantChatValue } from './assistantChatContext';
import { OpenLinkedChat } from './OpenLinkedChat';
import { renderWithProviders, signedIn } from '../../test/render';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';

const Where = () => <output>{useLocation().search}</output>;

function setup(route: string, phone = false) {
  server.use(http.get(apiUrl('/businesses'), () => ok([{ _id: 'biz-1' }, { _id: 'biz-2' }])));
  const loadConversation = vi.fn();
  const onOpen = vi.fn();
  const view = renderWithProviders(
    <ChatContext.Provider value={{ loadConversation } as unknown as AssistantChatValue}>
      <OpenLinkedChat phone={phone} onOpen={onOpen} />
      <Where />
    </ChatContext.Provider>,
    { preloadedState: signedIn('biz-1'), route }
  );
  return { loadConversation, onOpen, ...view };
}

describe('OpenLinkedChat', () => {
  it('switches to the business, opens the chat once and cleans the address', async () => {
    const { loadConversation, onOpen, store, container } = setup('/?business=biz-2&chat=c1');
    await waitFor(() => expect(onOpen).toHaveBeenCalled());
    expect(loadConversation.mock.calls).toEqual([['c1']]);
    expect(store.getState().auth.currentBusinessId).toBe('biz-2');
    await waitFor(() => expect(container.querySelector('output')).toHaveTextContent(/^$/));
  });

  it('opens the phone panel on a phone', async () => {
    const { onOpen, container } = setup('/?business=biz-1&chat=c1', true);
    await waitFor(() =>
      expect(container.querySelector('output')).toHaveTextContent('?panel=assistant')
    );
    expect(onOpen).not.toHaveBeenCalled();
  });

  it("does nothing for a business the user isn't in", async () => {
    const { loadConversation, store } = setup('/?business=other&chat=c1');
    await new Promise(r => setTimeout(r, 50));
    expect(loadConversation).not.toHaveBeenCalled();
    expect(store.getState().auth.currentBusinessId).toBe('biz-1');
  });
});
