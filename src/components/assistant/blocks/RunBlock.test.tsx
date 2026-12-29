import { act, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { Socket } from 'socket.io-client';
import { describe, expect, it, vi } from 'vitest';
import { WebSocketContext } from '../../../context/socketContext';
import { apiUrl, ok } from '../../../test/msw/handlers';
import { server } from '../../../test/msw/server';
import { renderWithProviders, signedIn } from '../../../test/render';
import type { AssistantRunQuestion, AssistantRunView } from '../../../types';
import { ChatContext, type AssistantChatValue } from '../assistantChatContext';
import { BillsTouched, ConfirmBlock, DisplayBlocks } from '.';

const url = apiUrl('/businesses/biz-1/assistant/runs/r1');

const view = (over: Partial<AssistantRunView> = {}): AssistantRunView => ({
  runId: 'r1',
  title: 'Updated 2 challans',
  risk: 'auto',
  state: 'done',
  total: 2,
  done: 2,
  failed: 0,
  leftOut: 1,
  undone: 0,
  summary: 'Vehicle UP13 → UP14',
  items: [
    { key: 'a', label: 'D-1', link: '/challans/1', status: 'done', canUndo: true },
    { key: 'b', label: 'D-2', status: 'done', canUndo: true },
    { key: 'c', label: 'D-3', status: 'left_out', problem: 'FY 2025-26 is closed for this site' },
  ],
  invalidate: ['Challan'],
  ...over,
});

function setup() {
  const handlers = new Map<string, (e: unknown) => void>();
  const socket = {
    on: (e: string, h: (d: unknown) => void) => handlers.set(e, h),
    off: (e: string) => handlers.delete(e),
  } as unknown as Socket;
  const refresh = vi.fn();
  const r = renderWithProviders(
    <WebSocketContext.Provider value={{ socket, isConnected: true }}>
      <ChatContext.Provider value={{ refresh } as unknown as AssistantChatValue}>
        <DisplayBlocks
          blocks={[{ type: 'run', runId: 'r1', title: 'Update challan', total: 3 }]}
          onAction={vi.fn()}
          disabled={false}
        />
      </ChatContext.Provider>
    </WebSocketContext.Provider>,
    { preloadedState: signedIn('biz-1') }
  );
  return { ...r, handlers, refresh };
}

describe('RunBlock', () => {
  it('says what changed in one card, with the records and reasons a tap away', async () => {
    server.use(http.get(url, () => ok(view())));
    const { user } = setup();
    expect(await screen.findByText('Updated 2 challans')).toBeInTheDocument();
    expect(screen.getByText('Vehicle UP13 → UP14')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'D-1', hidden: true })).toHaveAttribute(
      'href',
      '/challans/1'
    );
    await user.click(screen.getByText('1 not changed'));
    expect(screen.getByText('FY 2025-26 is closed for this site')).toBeVisible();
  });

  it('a change to one record says it all without a tap', async () => {
    const items = [{ key: 'a', label: 'Ramesh', status: 'done' as const, summary: 'Phone 98' }];
    server.use(http.get(url, () => ok(view({ title: 'Updated employee', summary: '', items }))));
    setup();
    expect(await screen.findByText('Ramesh')).toBeVisible();
    expect(screen.getByText('Phone 98')).toBeVisible();
    expect(screen.queryByText('1 changed')).not.toBeInTheDocument();
  });

  it('Undo puts it back and refreshes the app', async () => {
    const undone = view({
      done: 0,
      undone: 2,
      items: view().items.map(i => (i.canUndo ? { ...i, status: 'undone', canUndo: false } : i)),
    });
    server.use(
      http.get(url, () => ok(view())),
      http.post(`${url}/undo`, () => ok(undone))
    );
    const { user, refresh } = setup();
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    expect(await screen.findByText('2 put back')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument();
    expect(refresh).toHaveBeenCalledWith(['Challan']);
  });

  it('shows why an undo failed and keeps the button', async () => {
    server.use(
      http.get(url, () => ok(view())),
      http.post(`${url}/undo`, () =>
        HttpResponse.json({ error: { message: 'The assistant is busy' } }, { status: 409 })
      )
    );
    const { user } = setup();
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    expect(await screen.findByText('The assistant is busy')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Undo' })).toBeEnabled();
  });

  it('shows progress while it runs and refreshes the app once it is done', async () => {
    let state = view({ title: 'Updating 2 challans', state: 'running', done: 1 });
    server.use(http.get(url, () => ok(state)));
    const { handlers, refresh } = setup();
    expect(await screen.findByRole('progressbar')).toHaveAttribute('aria-valuenow', '1');
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument();
    state = view();
    act(() => handlers.get('assistant:run')?.({ runId: 'other' }));
    act(() => handlers.get('assistant:run')?.({ runId: 'r1' }));
    expect(await screen.findByText('Updated 2 challans')).toBeInTheDocument();
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
  });

  it('an old run that is gone leaves its title', async () => {
    const reads = vi.fn();
    server.use(
      http.get(url, () => {
        reads();
        return HttpResponse.json({ error: { message: 'Run not found' } }, { status: 404 });
      })
    );
    setup();
    await waitFor(() => expect(reads).toHaveBeenCalled());
    expect(await screen.findByText('Update challan')).toBeInTheDocument();
    expect(screen.queryByText('Run not found')).not.toBeInTheDocument();
  });

  it('a run that cannot be read offers a retry', async () => {
    server.use(
      http.get(url, () =>
        HttpResponse.json({ error: { message: 'Server error' } }, { status: 500 })
      )
    );
    setup();
    expect(await screen.findByText('Server error')).toBeInTheDocument();
    expect(screen.getByText('Update challan')).toBeInTheDocument();
  });
});

describe('ConfirmBlock for many records', () => {
  const question = (over: Partial<AssistantRunQuestion> = {}): AssistantRunQuestion => ({
    runId: 'r1',
    ready: 12,
    summary: 'Cartage 500 → 800',
    records: Array.from({ length: 12 }, (_, i) => ({ label: `D-${i + 1}` })),
    leftOut: [{ label: 'D-99', reason: 'It is cancelled' }],
    needsReason: 0,
    ...over,
  });
  function ask(run: AssistantRunQuestion) {
    const onConfirm = vi.fn();
    const r = renderWithProviders(
      <ConfirmBlock
        block={{
          type: 'confirm',
          title: 'Update 12 challans',
          fields: [{ label: 'D-1', value: { kind: 'text', value: 'a line per record' } }],
          toolCallIds: ['t'],
          run,
        }}
        onConfirm={onConfirm}
        onCancel={vi.fn()}
        disabled={false}
      />
    );
    return { ...r, onConfirm };
  }

  it('says the change once; the records open from their count', async () => {
    const { user, onConfirm } = ask(question());
    expect(screen.getByText('Cartage 500 → 800')).toBeInTheDocument();
    expect(screen.queryByText('a line per record')).not.toBeInTheDocument();
    await user.click(screen.getByText('12 records'));
    expect(screen.queryByText('D-12')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Show all 12' }));
    expect(screen.getByText('D-12')).toBeVisible();
    await user.click(screen.getByText('1 left out'));
    expect(screen.getByText('It is cancelled')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(onConfirm).toHaveBeenCalledWith(undefined);
  });

  it('issued bills: says a note is drafted and needs a reason, offered from the request', async () => {
    const { user, onConfirm } = ask(
      question({ needsReason: 2, bills: ['INV-1', 'INV-2'], reason: 'cartage was wrong' })
    );
    expect(screen.getByRole('status')).toHaveTextContent(
      'INV-1, INV-2 are already issued, so they stay as they are. A credit or debit note is drafted for the difference.'
    );
    const box = screen.getByLabelText(/Reason/);
    await user.clear(box);
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.getByText('Enter a reason')).toBeInTheDocument();
    await user.type(box, 'agreed on phone');
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(onConfirm).toHaveBeenCalledWith('agreed on phone');
  });

  it('a change that is hard to take back never has a "Cancel" next to it', () => {
    ask(question({ tone: 'danger' }));
    expect(screen.getByRole('button', { name: 'Keep as is' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();
  });

  it('BillsTouched counts long lists and handles unknown bills', () => {
    const many = Array.from({ length: 7 }, (_, i) => `INV-${i}`);
    renderWithProviders(
      <>
        <section aria-label="many">
          <BillsTouched run={question({ needsReason: 1, bills: many })} />
        </section>
        <section aria-label="unknown">
          <BillsTouched run={question({ needsReason: 1 })} />
        </section>
        <section aria-label="one">
          <BillsTouched run={question({ needsReason: 1, bills: ['INV-9'] })} />
        </section>
      </>
    );
    const text = (name: string) => within(screen.getByRole('region', { name })).getByRole('status');
    expect(text('many')).toHaveTextContent('INV-4 and 2 more are already issued');
    expect(text('unknown')).toHaveTextContent('This changes an issued bill, which stays as it is.');
    expect(text('one')).toHaveTextContent('INV-9 is already issued, so it stays as it is.');
  });
});
