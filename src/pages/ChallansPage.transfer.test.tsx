/**
 * Site-to-site transfers on the Challans page: create, the list tag, and acting on both halves
 * once from a row or the bulk bar.
 */
import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { ChallansPage } from './ChallansPage';
import { renderWithProviders, signedIn } from '../test/render';
import { server } from '../test/msw/server';
import { apiUrl, ok, pagedOk } from '../test/msw/handlers';
import type { Challan, CreateTransferInput, GateReport } from '../types';

const INPUT = { date: '2026-06-10' } as unknown as CreateTransferInput;
vi.mock('../components/forms/TransferForm', () => ({
  TransferForm: ({ onSubmit }: { onSubmit: (data: CreateTransferInput) => void }) => (
    <button type="button" onClick={() => onSubmit(INPUT)}>
      Submit transfer
    </button>
  ),
}));

const CLEAN: GateReport = { affected: [], negative: [], requiresReason: false, blocked: null };
const challan = (over: Partial<Challan>) =>
  ({
    _id: 'c1',
    challanNumber: 'R-1',
    type: 'return',
    partyId: 'p1',
    agreementId: 'a1',
    date: '2026-06-10T00:00:00.000Z',
    items: [],
    status: 'draft',
    ...over,
  }) as unknown as Challan;
const link = (other: string) => ({
  id: 't1',
  rentDay: 'receiving' as const,
  otherChallanId: other,
});
const halves = (status: Challan['status'] = 'draft') => [
  challan({ transfer: link('c2'), status }),
  challan({ _id: 'c2', challanNumber: 'D-1', type: 'delivery', transfer: link('c1'), status }),
  challan({ _id: 'c3', challanNumber: 'D-2', type: 'delivery', status }),
];

/** Records each write as "METHOD path" (dry runs with "?"). */
function useApi(challans: Challan[], fail?: string) {
  const calls: string[] = [];
  const base = '/businesses/biz-1/challans';
  const reply = ({ request }: { request: Request }) => {
    const url = new URL(request.url);
    const dry = url.searchParams.get('dryRun') === 'true';
    const path = url.pathname.split('/challans')[1];
    calls.push(`${request.method} ${path}${dry ? '?' : ''}`);
    if (fail && path.startsWith(fail)) {
      return HttpResponse.json(
        { success: false, error: { code: 'X', message: 'Only 60 with party.' } },
        { status: 400 }
      );
    }
    return ok(dry ? { dryRun: true, report: CLEAN } : { id: 't1' });
  };
  server.use(
    http.get(apiUrl('/businesses'), () => ok([{ _id: 'biz-1', name: 'Patel Scaffold Co.' }])),
    http.get(apiUrl(base), ({ request }) => pagedOk(challans, request)),
    http.get(apiUrl('/businesses/biz-1/parties'), () => ok([])),
    http.get(apiUrl('/businesses/biz-1/inventory'), () => ok([])),
    http.post(apiUrl(`${base}/transfers`), reply),
    http.post(apiUrl(`${base}/transfers/:id/:action`), reply),
    http.delete(apiUrl(`${base}/transfers/:id`), reply),
    http.post(apiUrl(`${base}/:id/:action`), reply),
    http.delete(apiUrl(`${base}/:id`), reply)
  );
  return calls;
}
const renderPage = (route = '/challans') =>
  renderWithProviders(<ChallansPage />, { preloadedState: signedIn(), route });
const bar = () => screen.getByRole('region', { name: 'Bulk actions' });
type User = ReturnType<typeof renderPage>['user'];
const tick = async (user: User, ...numbers: string[]) => {
  const table = await screen.findByRole('table');
  for (const n of numbers)
    await user.click(within(table).getByRole('checkbox', { name: `Select ${n}` }));
};

describe('New transfer', () => {
  it('opens from the header and saves through the change gate', async () => {
    const calls = useApi([]);
    const { user } = renderPage();
    await user.click(await screen.findByRole('button', { name: 'New transfer' }));
    expect(screen.getByRole('dialog', { name: 'Create transfer' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Submit transfer' }));
    expect(await screen.findByText('Transfer created')).toBeInTheDocument();
    expect(calls).toEqual(['POST /transfers?', 'POST /transfers']);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens from the + sheet link', async () => {
    useApi([]);
    renderPage('/challans?new=transfer');
    expect(await screen.findByRole('dialog', { name: 'Create transfer' })).toBeInTheDocument();
  });

  it('says why it could not be saved', async () => {
    useApi([], '/transfers');
    const { user } = renderPage('/challans?new=transfer');
    await user.click(await screen.findByRole('button', { name: 'Submit transfer' }));
    expect(await screen.findByText('Only 60 with party.')).toBeInTheDocument();
  });
});

describe('transfers in the list', () => {
  it('tags linked challans only', async () => {
    useApi(halves());
    renderPage();
    const rows = within(await screen.findByRole('table')).getAllByRole('row');
    const tagged = rows.filter(r => within(r).queryByText('Transfer'));
    expect(tagged.map(r => within(r).getByRole('link').textContent)).toEqual(['R-1', 'D-1']);
  });

  it('a row Confirm confirms the transfer', async () => {
    const calls = useApi(halves());
    const { user } = renderPage();
    const table = await screen.findByRole('table');
    await user.click(within(table).getAllByRole('button', { name: 'Confirm' })[0]);
    const dialog = screen.getByRole('dialog', { name: 'Confirm transfer?' });
    expect(dialog).toHaveTextContent('Both challans of a transfer change together.');
    await user.click(within(dialog).getByRole('button', { name: 'Confirm' }));
    await waitFor(() =>
      expect(calls).toEqual(['POST /transfers/t1/confirm?', 'POST /transfers/t1/confirm'])
    );
  });
});

describe('bulk actions on transfers', () => {
  it('confirms a fully selected transfer once, beside a normal challan', async () => {
    const calls = useApi(halves());
    const { user } = renderPage();
    await tick(user, 'R-1', 'D-1', 'D-2');
    await user.click(within(bar()).getByRole('button', { name: 'Confirm 3' }));
    const dialog = screen.getByRole('dialog', { name: 'Confirm 3 challans?' });
    expect(dialog).toHaveTextContent('Both challans of a transfer change together.');
    await user.click(within(dialog).getByRole('button', { name: 'Confirm' }));
    expect(await screen.findByText(/3 confirmed/)).toBeInTheDocument();
    expect(calls.filter(c => !c.endsWith('?')).sort()).toEqual([
      'POST /c3/confirm',
      'POST /transfers/t1/confirm',
    ]);
  });

  it('one half selected still acts on the transfer', async () => {
    const calls = useApi(halves());
    const { user } = renderPage();
    await tick(user, 'D-1');
    await user.click(within(bar()).getByRole('button', { name: 'Delete 1' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete 1 challan?' });
    expect(dialog).toHaveTextContent('Both challans of a transfer change together.');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(calls).toEqual(['DELETE /transfers/t1']));
  });

  it('cancels a confirmed transfer once', async () => {
    const calls = useApi(halves('confirmed'));
    const { user } = renderPage();
    await tick(user, 'R-1', 'D-1');
    await user.click(within(bar()).getByRole('button', { name: 'Delete 2' }));
    await user.click(
      within(screen.getByRole('dialog', { name: 'Delete 2 challans?' })).getByRole('button', {
        name: 'Delete',
      })
    );
    await waitFor(() =>
      expect(calls).toEqual(['POST /transfers/t1/cancel?', 'POST /transfers/t1/cancel'])
    );
  });

  it('a normal selection says nothing about transfers', async () => {
    useApi(halves());
    const { user } = renderPage();
    await tick(user, 'D-2');
    await user.click(within(bar()).getByRole('button', { name: 'Confirm 1' }));
    expect(screen.getByRole('dialog')).not.toHaveTextContent('transfer');
  });

  it('names both selected halves when it is refused', async () => {
    useApi(halves(), '/transfers');
    const { user } = renderPage();
    await tick(user, 'R-1', 'D-1');
    await user.click(within(bar()).getByRole('button', { name: 'Confirm 2' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Confirm' }));
    const done = await screen.findByRole('dialog', { name: 'Done' });
    expect(done).toHaveTextContent('R-1');
    expect(done).toHaveTextContent('D-1');
    expect(done).toHaveTextContent('Only 60 with party.');
  });
});
