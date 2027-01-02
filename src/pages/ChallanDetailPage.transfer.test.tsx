/** A challan that is half of a site-to-site transfer: every action runs on the transfer. */
import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { Route, Routes } from 'react-router-dom';
import { ChallanDetailPage } from './ChallanDetailPage';
import { renderWithProviders, signedIn } from '../test/render';
import { actAs } from '../test/role';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';
import type { Challan, UpdateTransferInput } from '../types';

const EDIT = { date: '2026-06-12' } as unknown as UpdateTransferInput;
vi.mock('../components/forms/TransferForm', () => ({
  TransferForm: ({ onSubmit }: { onSubmit: (data: UpdateTransferInput) => void }) => (
    <button type="button" onClick={() => onSubmit(EDIT)}>
      Submit transfer
    </button>
  ),
}));

const half = (over: Partial<Challan> = {}) =>
  ({
    _id: 'c1',
    challanNumber: 'R-1',
    type: 'return',
    partyId: 'p1',
    agreementId: 'AG-1',
    date: '2026-06-10T00:00:00.000Z',
    items: [{ itemId: 'i1', itemName: 'Pipe', quantity: 40 }],
    status: 'draft',
    transfer: { id: 't1', rentDay: 'receiving', otherChallanId: 'c2' },
    ...over,
  }) as unknown as Challan;
const other = (over: Partial<Challan> = {}) =>
  half({
    _id: 'c2',
    challanNumber: 'D-1',
    type: 'delivery',
    partyId: 'p2',
    agreementId: 'AG-2',
    transfer: undefined,
    ...over,
  });
const CLEAN = { affected: [], negative: [], requiresReason: false, blocked: null };

function setup(from: Challan = half(), to: Challan | null = other()) {
  const calls: string[] = [];
  const base = '/businesses/biz-1/challans';
  const reply = async ({ request }: { request: Request }) => {
    const url = new URL(request.url);
    const dry = url.searchParams.get('dryRun') === 'true';
    calls.push(`${request.method} ${url.pathname.split('/challans')[1]}${dry ? '?' : ''}`);
    return ok(dry ? { dryRun: true, report: CLEAN } : { id: 't1' });
  };
  const status = to && from.status === to.status ? from.status : 'incomplete';
  server.use(
    http.get(apiUrl('/businesses'), () => ok([])),
    http.get(apiUrl(`${base}/c1`), () => ok(from)),
    http.get(apiUrl(`${base}/transfers/t1`), () =>
      to
        ? ok({ id: 't1', rentDay: 'receiving', chargeTo: 'receiving', status, from, to })
        : HttpResponse.json(
            { success: false, error: { code: 'TRANSFER_INCOMPLETE', message: 'One half' } },
            { status: 409 }
          )
    ),
    http.get(apiUrl('/businesses/biz-1/parties'), () =>
      ok([
        { _id: 'p1', name: 'Mehta', agreements: [{ agreementId: 'AG-1', siteCode: 'A' }] },
        { _id: 'p2', name: 'Om', agreements: [{ agreementId: 'AG-2', siteCode: 'B' }] },
      ])
    ),
    http.get(apiUrl('/businesses/biz-1/inventory'), () => ok([])),
    http.put(apiUrl(`${base}/transfers/t1`), reply),
    http.delete(apiUrl(`${base}/transfers/t1`), reply),
    http.post(apiUrl(`${base}/transfers/t1/:action`), reply)
  );
  const view = renderWithProviders(
    <Routes>
      <Route path="/challans/:challanId" element={<ChallanDetailPage />} />
      <Route path="*" element={<div>elsewhere</div>} />
    </Routes>,
    { preloadedState: signedIn(), route: '/challans/c1' }
  );
  return { ...view, calls };
}
type User = ReturnType<typeof setup>['user'];
const answer = async (user: User, title: string, button: string) => {
  const dialog = await screen.findByRole('dialog', { name: title });
  expect(dialog).toHaveTextContent('R-1');
  expect(dialog).toHaveTextContent('D-1');
  await user.click(within(dialog).getByRole('button', { name: button }));
};
const more = async (user: User, item: RegExp) => {
  await user.click(await screen.findByRole('button', { name: 'More actions' }));
  await user.click(screen.getByRole('menuitem', { name: item }));
};

describe('half of a transfer', () => {
  it('links to the other half and says who pays for the day', async () => {
    setup();
    expect(await screen.findByRole('link', { name: 'Om · B' })).toHaveAttribute(
      'href',
      '/challans/c2'
    );
    expect(screen.getByText('Transfer to')).toBeInTheDocument();
    expect(screen.getByText(/receiving site pays from 10 Jun/)).toBeInTheDocument();
  });

  it('confirms both', async () => {
    const { user, calls } = setup();
    await screen.findByRole('link', { name: 'Om · B' });
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await answer(user, 'Confirm transfer?', 'Confirm transfer');
    expect(await screen.findByText('Transfer confirmed')).toBeInTheDocument();
    expect(calls).toEqual(['POST /transfers/t1/confirm?', 'POST /transfers/t1/confirm']);
  });

  it('edits both', async () => {
    const { user, calls } = setup();
    await screen.findByRole('link', { name: 'Om · B' });
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    await screen.findByRole('dialog', { name: 'Edit transfer R-1 and D-1' });
    await user.click(screen.getByRole('button', { name: 'Submit transfer' }));
    expect(await screen.findByText('Transfer saved')).toBeInTheDocument();
    expect(calls).toEqual(['PUT /transfers/t1?', 'PUT /transfers/t1']);
  });

  it('deletes both drafts', async () => {
    const { user, calls } = setup();
    await screen.findByRole('link', { name: 'Om · B' });
    await more(user, /Delete draft/);
    await answer(user, 'Delete draft transfer?', 'Delete draft');
    expect(await screen.findByText('elsewhere')).toBeInTheDocument();
    expect(calls).toEqual(['DELETE /transfers/t1']);
  });

  it('cancels both', async () => {
    const { user, calls } = setup(half({ status: 'confirmed' }), other({ status: 'confirmed' }));
    await screen.findByRole('link', { name: 'Om · B' });
    await more(user, /Cancel transfer/);
    await answer(user, 'Cancel transfer?', 'Cancel transfer');
    expect(await screen.findByText('Transfer cancelled')).toBeInTheDocument();
    expect(calls).toEqual(['POST /transfers/t1/cancel?', 'POST /transfers/t1/cancel']);
  });

  it('finishes a half-confirmed transfer', async () => {
    const { user, calls } = setup(half({ status: 'confirmed' }));
    expect(await screen.findByText(/Only one half is confirmed/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Finish transfer' }));
    await answer(user, 'Confirm transfer?', 'Confirm transfer');
    await waitFor(() => expect(calls).toHaveLength(2));
  });

  it('finishes a half-cancelled transfer, from the cancelled half too', async () => {
    const { user, calls } = setup(half({ status: 'cancelled' }), other({ status: 'confirmed' }));
    expect(await screen.findByText(/Only one half is cancelled/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Finish cancelling' }));
    await answer(user, 'Cancel transfer?', 'Cancel transfer');
    await waitFor(() => expect(calls).toContain('POST /transfers/t1/cancel'));
  });

  it('a half saved alone can only be deleted', async () => {
    const { user, calls } = setup(half({ transfer: { id: 't1', rentDay: 'receiving' } }), null);
    expect(await screen.findByText(/Only one half of this transfer was saved/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Confirm' })).not.toBeInTheDocument();
    await more(user, /Delete draft/);
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete draft' })
    );
    await waitFor(() => expect(calls).toEqual(['DELETE /transfers/t1']));
  });
});

describe('half of a transfer, by role', () => {
  it('the yard confirms it but does not delete it', async () => {
    actAs('staff');
    const { user } = setup();
    expect(await screen.findByRole('button', { name: 'Confirm' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'More actions' }));
    expect(screen.queryByRole('menuitem', { name: /delete/i })).not.toBeInTheDocument();
  });

  it('the yard cannot finish a cancel', async () => {
    actAs('staff');
    setup(half({ status: 'cancelled' }), other({ status: 'confirmed' }));
    expect(await screen.findByText(/Only one half is cancelled/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Finish cancelling' })).not.toBeInTheDocument();
  });

  it('the CA only downloads', async () => {
    actAs('viewer');
    setup();
    expect(await screen.findByRole('link', { name: 'Om · B' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /download/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Confirm' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
  });
});
