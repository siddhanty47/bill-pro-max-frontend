import type { ReactElement } from 'react';
import { act, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import type { Socket } from 'socket.io-client';
import { WebSocketContext } from '../../../context/socketContext';
import { server } from '../../../test/msw/server';
import { apiUrl, ok } from '../../../test/msw/handlers';
import { renderWithProviders, signedIn } from '../../../test/render';
import type { AssistantDisplayBlock, AssistantJob } from '../../../types';
import { DisplayBlocks } from '.';

type Handler = (data: unknown) => void;

/** The finished job's summary line. */
const summary = (_: string, el: Element | null): boolean =>
  el?.tagName === 'P' && /^\d+ bills? made/.test(el.textContent ?? '');

type ProgressBlockT = Extract<AssistantDisplayBlock, { type: 'progress' }>;
const block: ProgressBlockT = {
  type: 'progress',
  jobId: 'job-1',
  kind: 'monthlyBills',
  title: 'Bills for Sep 2026',
  total: 2,
};

const job = (over: Partial<AssistantJob> = {}): AssistantJob => ({
  jobId: 'job-1',
  kind: 'monthlyBills',
  title: 'Bills for Sep 2026',
  status: 'running',
  total: 2,
  done: 1,
  failed: 0,
  items: [
    {
      key: 'AG-A',
      label: 'Mehta Builders · A',
      status: 'done',
      result: { billId: 'b1', billNumber: 'INV-0001', totalAmount: 1250 },
    },
    { key: 'AG-B', label: 'Mehta Builders · B', status: 'queued' },
  ],
  createdAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-10-01T00:00:00.000Z',
  ...over,
});

const finished = job({
  status: 'done',
  done: 1,
  failed: 1,
  items: [
    job().items[0],
    { key: 'AG-B', label: 'Mehta Builders · B', status: 'failed', error: 'No challans' },
  ],
});

function setup(responses: Array<AssistantJob | 'error'>, shown: ProgressBlockT = block) {
  const calls = { count: 0 };
  server.use(
    http.get(apiUrl('/businesses/biz-1/assistant/jobs/job-1'), () => {
      const next = responses[Math.min(calls.count, responses.length - 1)];
      calls.count += 1;
      return next === 'error'
        ? HttpResponse.json({ error: { message: 'Job not found' } }, { status: 404 })
        : ok(next);
    })
  );
  const handlers = new Map<string, Handler>();
  const socket = {
    on: (event: string, h: Handler) => handlers.set(event, h),
    off: (event: string) => handlers.delete(event),
  } as unknown as Socket;
  const state = signedIn('biz-1');
  const ui = (el: ReactElement) => (
    <WebSocketContext.Provider value={{ socket, isConnected: true }}>
      {el}
    </WebSocketContext.Provider>
  );
  const onNavigate = vi.fn();
  const view = renderWithProviders(
    ui(
      <DisplayBlocks blocks={[shown]} onAction={vi.fn()} disabled={false} onNavigate={onNavigate} />
    ),
    { preloadedState: { ...state, auth: { ...state.auth!, isAuthenticated: false } } }
  );
  const dispatch = vi.spyOn(view.store, 'dispatch');
  const invalidated = () =>
    dispatch.mock.calls
      .map(([action]) => action as { type?: string; payload?: unknown })
      .filter(a => a?.type === 'api/invalidateTags')
      .map(a => a.payload);
  return { ...view, calls, handlers, invalidated, onNavigate };
}

describe('ProgressBlock', () => {
  it('shows progress while running and the results once the socket says it is done', async () => {
    const { handlers, invalidated, user, onNavigate } = setup([job(), finished]);

    expect(await screen.findByText(/Making bills:/)).toHaveTextContent('Making bills: 1/2 done');
    expect(screen.getByRole('progressbar', { name: 'Making bills progress' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'INV-0001' })).toHaveAttribute('href', '/bills/b1');

    act(() => handlers.get('assistant:job')?.({ jobId: 'other' }));
    act(() => handlers.get('assistant:job')?.({ jobId: 'job-1' }));

    expect(await screen.findByText(summary)).toHaveTextContent('1 bill made, 1 failed');
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    const table = screen.getByRole('table', { name: 'Bills made' });
    expect(within(table).getByText('Mehta Builders · A')).toBeInTheDocument();
    expect(within(table).getByText('₹1,250')).toBeInTheDocument();
    expect(screen.getByText('Mehta Builders · B: No challans')).toBeInTheDocument();
    await waitFor(() => expect(invalidated()).toEqual([['Bill', 'BillNote', 'Dashboard']]));

    await user.click(screen.getByRole('link', { name: 'INV-0001' }));
    expect(onNavigate).toHaveBeenCalled();
  });

  it('a job already done when shown does not refresh other caches', async () => {
    const { invalidated, unmount, handlers } = setup([job({ status: 'done', done: 2, items: [] })]);

    expect(await screen.findByText(summary)).toHaveTextContent('2 bills made');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(invalidated()).toEqual([]);
    unmount();
    expect(handlers.has('assistant:job')).toBe(false);
  });

  it('a create job already done when first shown refreshes once', async () => {
    const created = job({
      kind: 'challanCreate',
      title: 'Creating 1 challan',
      status: 'done',
      total: 1,
      done: 1,
      items: [
        {
          key: 'p1',
          label: 'Photo 1 · Mehta Builders',
          status: 'done',
          result: { challanId: 'c1', challanNumber: 'D-0001' },
        },
      ],
    });
    const { invalidated, calls } = setup([created], {
      ...block,
      kind: 'challanCreate',
      title: 'Creating 1 challan',
      total: 1,
    });

    await waitFor(() =>
      expect(invalidated()).toEqual([
        ['Challan', 'Inventory', 'Bill', 'BillNote', 'Dashboard', 'AssistantJob'],
      ])
    );
    // Its own refetch after the refresh doesn't refresh again
    await waitFor(() => expect(calls.count).toBeGreaterThan(1));
    expect(invalidated()).toHaveLength(1);
  });

  it('shows the error with a retry when the job cannot be read', async () => {
    const { calls, user } = setup(['error', job()]);

    expect(await screen.findByText('Job not found')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText(/Making bills:/)).toBeInTheDocument();
    expect(calls.count).toBe(2);
  });
});
