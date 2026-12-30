import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http } from 'msw';
import PhoneAssistant from './PhoneAssistant';
import AssistantChatProvider from './AssistantChatProvider';
import AssistantPageContextProvider from './AssistantPageContextProvider';
import { renderWithProviders, signedIn } from '../../test/render';
import { server } from '../../test/msw/server';
import { readCss } from '../../test/readCss';
import { apiUrl, ok } from '../../test/msw/handlers';
import type { AssistantRunResult } from '../../types';

/** Layout jsdom can't compute: the message list is 400px tall over `scrollHeight` of content. */
const layout = { scrollHeight: 400, clientHeight: 400, turnTop: 0 };
let scrollTo: ReturnType<typeof vi.fn>;
let resize: () => void = () => {};

beforeEach(() => {
  Object.assign(layout, { scrollHeight: 400, clientHeight: 400, turnTop: 0 });
  vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockImplementation(() => layout.scrollHeight);
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(() => layout.clientHeight);
  vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(() => layout.turnTop);
  scrollTo = vi.fn();
  Element.prototype.scrollTo = scrollTo as unknown as typeof Element.prototype.scrollTo;
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        resize = callback;
      }
      observe() {}
      disconnect() {}
    }
  );
  server.use(http.get(apiUrl('/businesses'), () => ok([])));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const done = (message: string): AssistantRunResult => ({
  status: 'completed',
  conversationId: 'c1',
  message,
  displays: [],
  invalidate: [],
});

const reply = (result: AssistantRunResult) =>
  server.use(http.post(apiUrl('/businesses/biz-1/assistant/chat'), () => ok(result)));

function setup() {
  const onClose = vi.fn();
  const tree = (open: boolean) => (
    <AssistantPageContextProvider>
      <AssistantChatProvider>
        <PhoneAssistant open={open} onClose={onClose} />
      </AssistantChatProvider>
    </AssistantPageContextProvider>
  );
  const utils = renderWithProviders(tree(true), { preloadedState: signedIn(), route: '/bills' });
  return { ...utils, onClose, show: (open: boolean) => utils.rerender(tree(open)) };
}

const input = () => screen.getByLabelText('Message the assistant');
const messages = () => screen.getByRole('log');

async function ask(user: ReturnType<typeof setup>['user'], text: string) {
  await user.type(input(), text);
  await user.click(screen.getByRole('button', { name: 'Send' }));
}

/** The user drags the list to `top` (and the browser reports it). */
function scrollListTo(top: number) {
  messages().scrollTop = top;
  fireEvent.scroll(messages());
}

describe('PhoneAssistant', () => {
  it('has chat history and new chat in the header, and no close button', async () => {
    reply(done('Two bills.'));
    const { user } = setup();
    expect(screen.getByRole('heading', { name: 'Assistant' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /close/i })).not.toBeInTheDocument();

    await ask(user, 'bills');
    expect(await screen.findByText('Two bills.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'New chat' }));
    expect(screen.queryByText('Two bills.')).not.toBeInTheDocument();
  });

  it('keeps the page chip inside the message box', () => {
    setup();
    const box = input().closest('form')!;
    expect(
      within(box).getByRole('button', { name: "Don't send this page with the message" })
    ).toBeInTheDocument();
  });

  it('starts the message box at one line', () => {
    setup();
    expect(input()).toHaveAttribute('rows', '1');
  });

  it('closes the keyboard on send and moves the question to the top', async () => {
    reply(done('Two bills.'));
    const { user } = setup();
    layout.turnTop = 900;
    layout.scrollHeight = 1300;
    await ask(user, 'bills');

    expect(input()).not.toHaveFocus();
    expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 900 - 16 }));
    scrollTo.mockClear();
    await screen.findByText('Two bills.');
    // The answer fills in below: the question stays where it is.
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('offers a jump to the latest message only while scrolled up', async () => {
    const { user } = setup();
    expect(screen.queryByRole('button', { name: 'Go to latest' })).not.toBeInTheDocument();
    layout.scrollHeight = 2000;
    scrollListTo(300);
    await user.click(screen.getByRole('button', { name: 'Go to latest' }));
    expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 2000 }));
    scrollListTo(1600);
    expect(screen.queryByRole('button', { name: 'Go to latest' })).not.toBeInTheDocument();
  });

  it('stays at the latest message when the keyboard shrinks the list, unless reading older ones', () => {
    setup();
    layout.scrollHeight = 2000;
    scrollListTo(1600);
    act(() => resize());
    layout.clientHeight = 200;
    act(() => resize());
    expect(messages().scrollTop).toBe(2000);

    scrollListTo(300);
    layout.clientHeight = 400;
    act(() => resize());
    expect(messages().scrollTop).toBe(300);
  });

  it('keeps the reading position when the screen is closed and opened again', () => {
    const { show } = setup();
    layout.scrollHeight = 2000;
    scrollListTo(300);
    const list = messages();
    show(false);
    list.scrollTop = 0; // what a browser does to a hidden list
    show(true);
    expect(list.scrollTop).toBe(300);
  });

  it('closes the keyboard when the chat is dragged down', async () => {
    const { user } = setup();
    await user.click(input());
    fireEvent.touchStart(messages(), { touches: [{ clientY: 100 }] });
    fireEvent.touchMove(messages(), { touches: [{ clientY: 90 }] });
    expect(input()).toHaveFocus();
    fireEvent.touchMove(messages(), { touches: [{ clientY: 140 }] });
    expect(input()).not.toHaveFocus();
  });

  describe('chat history', () => {
    const now = new Date().toISOString();
    beforeEach(() => {
      server.use(
        http.get(apiUrl('/businesses/biz-1/assistant/conversations'), () =>
          ok([{ _id: 'c9', title: 'Overdue bills', createdAt: now, updatedAt: now }])
        ),
        http.get(apiUrl('/businesses/biz-1/assistant/conversations/c9'), () =>
          ok({
            _id: 'c9',
            title: 'Overdue bills',
            parts: [
              { kind: 'user', text: 'Which are overdue?' },
              { kind: 'text', text: 'INV/7 is overdue.' },
            ],
          })
        )
      );
    });

    it('reopens a past chat and closes the drawer', async () => {
      const { user } = setup();
      await user.click(screen.getByRole('button', { name: 'Chat history' }));
      const drawer = screen.getByRole('dialog', { name: 'Chat history' });
      await user.click(await within(drawer).findByRole('button', { name: 'Overdue bills' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(await screen.findByText('INV/7 is overdue.')).toBeInTheDocument();
    });

    it('closes with Escape or a tap outside, giving focus back', async () => {
      const { user } = setup();
      const open = screen.getByRole('button', { name: 'Chat history' });
      await user.click(open);
      await user.keyboard('{Escape}');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(open).toHaveFocus();
      await user.click(open);
      await user.click(screen.getByTestId('history-backdrop'));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('closes after following a link, so the page is visible', async () => {
    reply(done('See [INV/1](/bills/abc).'));
    const { user, onClose } = setup();
    await ask(user, 'bill');
    await user.click(await screen.findByRole('link', { name: 'INV/1' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it('never starts messages behind the frosted header', async () => {
    const css = await readCss('src/components/assistant/AssistantChat.module.css');
    // One rule sets the top padding (header included); no other may replace it
    const tops = [...css.matchAll(/\.messages\s*\{([^}]*)\}/g)].flatMap(([, rule]) =>
      [...rule.matchAll(/(?<![-\w])padding(?:-top|-block)?:\s*([^;]+);/g)].map(m => m[1])
    );
    expect(tops).toHaveLength(1);
    expect(tops[0]).toContain('var(--chat-header');
  });

  it('fills exactly the space above the keyboard while typing', async () => {
    const css = await readCss('src/components/assistant/PhoneAssistant.module.css');
    // The screen keeps its place; only the frame's height changes (and animates).
    expect(css).toMatch(/\n\.frame\s*\{[^}]*transition:\s*height/);
    expect(css).toMatch(
      /data-keyboard\]\)\s*\.frame\s*\{\s*height:\s*var\(--visible-height\);\s*\}/
    );
  });
});
