import { describe, expect, it } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';
import { renderWithProviders, signedIn } from '../../test/render';
import type { Setup, SetupStepId } from '../../types';
import { SetupChecklist } from './SetupChecklist';

const ORDER: SetupStepId[] = ['details', 'items', 'parties', 'siteStock', 'challan', 'bill'];
const upTo = (next: SetupStepId): Setup => ({
  hidden: false,
  steps: ORDER.map((id, i) => ({ id, done: i < ORDER.indexOf(next) })),
});

function show(setup: Setup) {
  const sent: unknown[] = [];
  server.use(
    http.get(apiUrl('/businesses/biz-1/setup'), () => ok(setup)),
    http.patch(apiUrl('/businesses/biz-1/setup'), async ({ request }) => {
      const body = (await request.json()) as { hidden?: boolean };
      sent.push(body);
      return ok(body.hidden ? { ...setup, hidden: true } : upTo('challan'));
    })
  );
  return {
    sent,
    ...renderWithProviders(<SetupChecklist businessId="biz-1" />, { preloadedState: signedIn() }),
  };
}

describe('SetupChecklist', () => {
  it('offers to go on with a setup that is not finished, or to end it', async () => {
    const { user, sent } = show({ ...upTo('items'), talkOpen: true });
    expect(await screen.findByRole('link', { name: 'Go on with setup' })).toHaveAttribute(
      'href',
      '/setup'
    );
    expect(screen.queryByText('Get to your first bill')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'I will do the rest alone' }));
    expect(await screen.findByText('4 of 6 done')).toBeInTheDocument();
    expect(sent).toEqual([{ talkDone: true }]);
  });

  it('shows what is done and opens the next step', async () => {
    show(upTo('parties'));
    expect(
      await screen.findByRole('heading', { name: 'Get to your first bill' })
    ).toBeInTheDocument();
    expect(screen.getByText('2 of 6 done')).toBeInTheDocument();
    expect(screen.getAllByRole('img', { name: 'Done' })).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'Add party' })).toHaveAttribute(
      'href',
      '/parties?new=party'
    );
  });

  it('hides when asked', async () => {
    const { user, sent } = show(upTo('items'));
    await user.click(await screen.findByRole('button', { name: 'Hide' }));
    await waitFor(() => expect(screen.queryByRole('heading')).not.toBeInTheDocument());
    expect(sent).toEqual([{ hidden: true }]);
  });

  it('nothing at a site moves on to the first challan', async () => {
    const { user, sent } = show(upTo('siteStock'));
    await user.click(await screen.findByRole('button', { name: 'Nothing is at a site' }));
    expect(await screen.findByText('4 of 6 done')).toBeInTheDocument();
    expect(sent).toEqual([{ siteStockDone: true }]);
  });

  it('says so when a change fails', async () => {
    const { user } = show(upTo('items'));
    server.use(
      http.patch(apiUrl('/businesses/biz-1/setup'), () =>
        HttpResponse.json({ success: false, message: 'Nope' }, { status: 500 })
      )
    );
    await user.click(await screen.findByRole('button', { name: 'Hide' }));
    expect(await screen.findByText('Nope')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Hide' })).toBeEnabled());
  });

  it('copies items from another business, never offering the open one', async () => {
    const sent: unknown[] = [];
    server.use(
      http.get(apiUrl('/businesses'), () =>
        ok([
          { _id: 'biz-1', name: 'Patel' },
          { _id: 'biz-2', name: 'Gupta' },
        ])
      ),
      http.post(apiUrl('/businesses/biz-1/inventory/starter-items'), async ({ request }) => {
        sent.push(await request.json());
        return ok({ imported: sent.length === 1 ? 3 : 0, skipped: 0, total: 3 });
      })
    );
    const { user } = show(upTo('items'));
    const copy = await screen.findByRole('button', { name: 'Copy from Gupta' });
    expect(screen.queryByRole('button', { name: 'Copy from Patel' })).not.toBeInTheDocument();
    await user.click(copy);
    expect(await screen.findByText('3 items copied')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Copy from Gupta' }));
    expect(await screen.findByText('No new items in Gupta')).toBeInTheDocument();
    expect(sent[0]).toEqual({ fromBusinessId: 'biz-2' });
  });

  it('is gone when all steps are done', async () => {
    const { store } = show({ hidden: false, steps: [{ id: 'bill', done: true }] });
    await waitFor(() =>
      expect(Object.values(store.getState().api.queries)[0]?.status).toBe('fulfilled')
    );
    expect(screen.queryByText(/first steps/i)).not.toBeInTheDocument();
  });
});
