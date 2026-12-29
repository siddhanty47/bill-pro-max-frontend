import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import ChatHistory from './ChatHistory';
import { ChatContext, type AssistantChatValue } from './assistantChatContext';
import { renderWithProviders, signedIn } from '../../test/render';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';
import type { AssistantConversationSummary } from '../../types';

function chatValue(over: Partial<AssistantChatValue> = {}): AssistantChatValue {
  return {
    parts: [],
    input: '',
    setInput: vi.fn(),
    busy: false,
    toolStatus: null,
    upload: null,
    pending: null,
    error: null,
    attachments: [],
    previews: [],
    recording: false,
    transcribing: false,
    activeContext: undefined,
    dismissContext: vi.fn(),
    conversationId: undefined,
    send: vi.fn(),
    respondToAction: vi.fn(),
    onCardAction: vi.fn(),
    onPickImages: vi.fn(),
    removeImage: vi.fn(),
    toggleRecording: vi.fn(),
    refresh: vi.fn(),
    newChat: vi.fn(),
    loadConversation: vi.fn(),
    ...over,
  };
}

const now = new Date().toISOString();
const list: AssistantConversationSummary[] = [
  { _id: 'c1', title: 'Stock of prop 2x2', createdAt: now, updatedAt: now },
  { _id: 'c2', title: 'Overdue bills', createdAt: now, updatedAt: now },
];

function setup(value: AssistantChatValue, rows = list) {
  server.use(http.get(apiUrl('/businesses/biz-1/assistant/conversations'), () => ok(rows)));
  return renderWithProviders(
    <ChatContext.Provider value={value}>
      <ChatHistory />
    </ChatContext.Provider>,
    { preloadedState: signedIn() }
  );
}

describe('ChatHistory', () => {
  it('lists conversations under a day heading', async () => {
    setup(chatValue());
    expect(await screen.findByRole('button', { name: 'Stock of prop 2x2' })).toBeInTheDocument();
    expect(screen.getByText('Today')).toBeInTheDocument();
  });

  it('click loads conversation', async () => {
    const value = chatValue();
    setup(value);
    await userEvent.click(await screen.findByRole('button', { name: 'Overdue bills' }));
    expect(value.loadConversation).toHaveBeenCalledWith('c2');
  });

  it('marks the open conversation', async () => {
    setup(chatValue({ conversationId: 'c1' }));
    expect(await screen.findByRole('button', { name: 'Stock of prop 2x2' })).toHaveAttribute(
      'aria-current',
      'true'
    );
    expect(screen.getByRole('button', { name: 'Overdue bills' })).not.toHaveAttribute(
      'aria-current'
    );
  });

  it('new chat calls newChat', async () => {
    const value = chatValue();
    setup(value);
    await userEvent.click(screen.getByRole('button', { name: 'New chat' }));
    expect(value.newChat).toHaveBeenCalled();
  });

  it('rows disabled while busy', async () => {
    setup(chatValue({ busy: true }));
    expect(await screen.findByRole('button', { name: 'Overdue bills' })).toBeDisabled();
  });

  it('empty state', async () => {
    setup(chatValue(), []);
    expect(await screen.findByText('No chats yet')).toBeInTheDocument();
  });

  it('untitled chats read "Untitled chat"', async () => {
    setup(chatValue(), [{ _id: 'c3', createdAt: now, updatedAt: now }]);
    expect(await screen.findByRole('button', { name: 'Untitled chat' })).toBeInTheDocument();
  });
});
