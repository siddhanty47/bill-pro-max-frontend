import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { Route, Routes, useLocation } from 'react-router-dom';
import { renderWithProviders, signedInWithRole } from '../test/render';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';
import type { AssistantRunResult } from '../types';
import { Layout } from './Layout';
import { PHONE_QUERY } from '../hooks/useMediaQuery';

vi.mock('socket.io-client', () => ({
  io: () => ({ on: vi.fn(), off: vi.fn(), disconnect: vi.fn() }),
}));

if (!Element.prototype.scrollTo) Element.prototype.scrollTo = () => {};

const own = window.location.origin;

function BillsPage() {
  const { search } = useLocation();
  return <p>bills page{search && ` ${search}`}</p>;
}

function setup(route = '/') {
  server.use(
    http.get(apiUrl('/businesses'), () =>
      ok([
        {
          _id: 'biz-1',
          name: 'Sharma Scaffolding',
          ownerUserId: 'user-1',
          settings: {},
          isActive: true,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ])
    ),
    http.get(apiUrl('/businesses/:businessId/search/index'), () =>
      ok({ version: 'v1', capabilities: { entities: true, bills: true, challans: true }, rows: [] })
    ),
    http.get(apiUrl('/businesses/biz-1/assistant/conversations'), () => ok([]))
  );
  return renderWithProviders(
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<p>home page</p>} />
        <Route path="bills" element={<BillsPage />} />
        <Route path="bills/:id" element={<p>bill page</p>} />
      </Route>
    </Routes>,
    { preloadedState: signedInWithRole(), route }
  );
}

/** The app frame, its postMessage spy, and a way to send messages from it. */
function frame() {
  const iframe = screen.getByTitle('App') as HTMLIFrameElement;
  const win = iframe.contentWindow!;
  const post = vi.spyOn(win, 'postMessage').mockImplementation(() => {});
  const send = (data: unknown) =>
    act(() => {
      window.dispatchEvent(new MessageEvent('message', { data, origin: own, source: win }));
    });
  return { iframe, post, send };
}

const reply = (result: AssistantRunResult) =>
  http.post(apiUrl('/businesses/biz-1/assistant/chat'), () => ok(result));

async function ask(text: string) {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Message the assistant'), text);
  await user.click(screen.getByRole('button', { name: 'Send' }));
  return user;
}

describe('Layout assistant mode', () => {
  beforeEach(() => {
    localStorage.removeItem('bpm.assistantMode');
    localStorage.removeItem('bpm.aiMode.widths');
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('Assistant mode switch toggles workspace', async () => {
    setup('/bills');
    const user = userEvent.setup();
    const toggle = screen.getByRole('switch', { name: 'Assistant mode' });
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByTitle('App')).toHaveAttribute('src', '/bills?embed=1');
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument();
    expect(screen.queryByText('bills page')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Assistant' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'New chat' })).toBeInTheDocument();
    expect(localStorage.getItem('bpm.assistantMode')).toBe('ai');
    await user.click(toggle);
    expect(screen.getByText('bills page')).toBeInTheDocument();
  });

  it('switch hidden on phone', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockImplementation((query: string) => ({
        matches: query === PHONE_QUERY,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }))
    );
    localStorage.setItem('bpm.assistantMode', 'ai');
    setup();
    expect(screen.queryByRole('switch', { name: 'Assistant mode' })).not.toBeInTheDocument();
    expect(screen.queryByTitle('App')).not.toBeInTheDocument();
    expect(screen.getByText('home page')).toBeInTheDocument();
  });

  it('follows the frame: parent URL and page context', async () => {
    localStorage.setItem('bpm.assistantMode', 'ai');
    setup('/');
    const { send } = frame();
    send({ type: 'bpm:location', path: '/bills/b1' });
    send({
      type: 'bpm:pageContext',
      context: { path: '/bills/b1', record: { type: 'bill', id: 'b1', label: 'INV/7' } },
    });
    expect(await screen.findByText('Bill INV/7')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('switch', { name: 'Assistant mode' }));
    expect(screen.getByText('bill page')).toBeInTheDocument();
  });

  it('the parent URL never takes the embed flag from the frame', async () => {
    localStorage.setItem('bpm.assistantMode', 'ai');
    setup('/');
    const { send } = frame();
    send({ type: 'bpm:location', path: '/bills?embed=1&status=overdue' });
    await userEvent.click(screen.getByRole('switch', { name: 'Assistant mode' }));
    expect(screen.getByText('bills page ?status=overdue')).toBeInTheDocument();
  });

  it('business settings open in the frame in AI mode', async () => {
    localStorage.setItem('bpm.assistantMode', 'ai');
    setup('/');
    const { post, send } = frame();
    send({ type: 'bpm:ready' });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Sharma Scaffolding' }));
    await user.click(screen.getByRole('menuitem', { name: 'Settings' }));
    expect(post).toHaveBeenLastCalledWith({ type: 'bpm:navigate', to: '/business' }, own);
  });

  it('chat links go to the frame', async () => {
    localStorage.setItem('bpm.assistantMode', 'ai');
    server.use(
      reply({
        status: 'completed',
        conversationId: 'c1',
        message: 'See [Prop 2x2](/inventory/i1).',
        displays: [],
        invalidate: [],
      })
    );
    setup();
    const { post, send } = frame();
    send({ type: 'bpm:ready' });
    const user = await ask('stock of prop 2x2');
    await user.click(await screen.findByRole('link', { name: 'Prop 2x2' }));
    expect(post).toHaveBeenLastCalledWith({ type: 'bpm:navigate', to: '/inventory/i1' }, own);
  });

  it('write invalidation reaches the frame', async () => {
    localStorage.setItem('bpm.assistantMode', 'ai');
    server.use(
      reply({
        status: 'completed',
        conversationId: 'c1',
        message: 'Recorded.',
        displays: [],
        invalidate: ['Payment'],
      })
    );
    setup();
    const { post, send } = frame();
    send({ type: 'bpm:ready' });
    await ask('record 500');
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith(
        { type: 'bpm:invalidate', tags: ['Payment', 'AuditLog'] },
        own
      )
    );
  });

  it('widths restore from bpm.aiMode.widths', () => {
    localStorage.setItem('bpm.assistantMode', 'ai');
    localStorage.setItem('bpm.aiMode.widths', JSON.stringify({ history: 300, app: 500 }));
    setup();
    expect(screen.getByRole('separator', { name: 'Resize chat history' })).toHaveAttribute(
      'aria-valuenow',
      '300'
    );
    expect(screen.getByRole('separator', { name: 'Resize app' })).toHaveAttribute(
      'aria-valuenow',
      '500'
    );
  });
});
