import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { PartyDepositsSection } from './PartyDepositsSection';
import { renderWithProviders, signedIn } from '../../test/render';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';
import type { Deposit, Party, PartyDeposits } from '../../types';

const PATH = '/businesses/biz-1/parties/p1/deposits';
const party = {
  _id: 'p1',
  name: 'Mehta Builders',
  sites: [
    { code: 'A', address: 'Site A Road' },
    { code: 'B', address: 'Site B Road' },
  ],
} as unknown as Party;

const entry = (over: Partial<Deposit>): Deposit =>
  ({
    _id: 'd1',
    businessId: 'biz-1',
    partyId: 'p1',
    siteCode: 'A',
    kind: 'received',
    amount: 10000,
    date: '2026-05-10',
    method: 'cash',
    createdAt: '2026-05-10',
    updatedAt: '2026-05-10',
    ...over,
  }) as Deposit;

const data: PartyDeposits = {
  entries: [
    entry({}),
    entry({ _id: 'd2', siteCode: 'B', amount: 500, kind: 'refunded', method: 'upi' }),
  ],
  summary: {
    sites: [
      {
        siteCode: 'A',
        purpose: 'security',
        agreed: 15000,
        received: 10000,
        refunded: 0,
        adjusted: 0,
        held: 10000,
        short: 5000,
      },
      {
        siteCode: 'B',
        purpose: 'security',
        agreed: 0,
        received: 500,
        refunded: 500,
        adjusted: 0,
        held: 0,
        short: 0,
      },
    ],
    totalHeld: 10000,
    advanceHeld: 0,
  },
};

const withAdvance: PartyDeposits = {
  entries: [...data.entries, entry({ _id: 'd9', purpose: 'advance', amount: 700, method: 'upi' })],
  summary: {
    sites: [
      ...data.summary.sites,
      {
        siteCode: 'A',
        purpose: 'advance',
        agreed: 0,
        received: 700,
        refunded: 0,
        adjusted: 0,
        held: 700,
        short: 0,
      },
    ],
    totalHeld: 10000,
    advanceHeld: 700,
  },
};

function renderSection(props: Partial<Parameters<typeof PartyDepositsSection>[0]> = {}) {
  const onRecordOpenChange = vi.fn();
  renderWithProviders(
    <PartyDepositsSection
      businessId="biz-1"
      party={party}
      duesBySite={{ A: 2000 }}
      recordOpen={false}
      onRecordOpenChange={onRecordOpenChange}
      {...props}
    />,
    { preloadedState: signedIn() }
  );
  return { onRecordOpenChange };
}

describe('PartyDepositsSection', () => {
  it('shows agreed, held and short per site, and the total held', async () => {
    server.use(http.get(apiUrl(PATH), () => ok(data)));
    renderSection();
    const table = await screen.findByRole('table', { name: 'Deposits' });
    const rowA = within(table).getAllByRole('row')[1];
    expect(rowA).toHaveTextContent('A');
    expect(rowA).toHaveTextContent('₹15,000');
    expect(rowA).toHaveTextContent('₹10,000');
    expect(rowA).toHaveTextContent('₹5,000');
    expect(screen.getByText(/Total held/)).toHaveTextContent('₹10,000');
    expect(await screen.findByRole('table', { name: 'Deposit history' })).toBeInTheDocument();
  });

  it('labels a balance held on a closed site Owed to client', async () => {
    const closedA: PartyDeposits = {
      ...data,
      summary: {
        ...data.summary,
        sites: data.summary.sites.map(x => ({ ...x, closed: x.siteCode === 'A' })),
      },
    };
    server.use(http.get(apiUrl(PATH), () => ok(closedA)));
    renderSection();
    const table = await screen.findByRole('table', { name: 'Deposits' });
    const [, rowA, rowB] = within(table).getAllByRole('row');
    expect(rowA).toHaveTextContent('Owed to client');
    expect(rowB).not.toHaveTextContent('Owed to client');
  });

  it('shows advances on their own rows and refunds an advance as an advance', async () => {
    const user = userEvent.setup();
    let body: unknown;
    server.use(
      http.get(apiUrl(PATH), () => ok(withAdvance)),
      http.post(apiUrl(PATH), async ({ request }) => {
        body = await request.json();
        return ok(entry({ _id: 'd10', kind: 'refunded', purpose: 'advance' }));
      })
    );
    renderSection();
    const table = await screen.findByRole('table', { name: 'Deposits' });
    const rows = within(table).getAllByRole('row');
    expect(rows[1]).toHaveTextContent('Security deposit');
    expect(rows[3]).toHaveTextContent('Advance');
    expect(screen.getByText(/Total held/)).toHaveTextContent('Advances ₹700');
    const history = screen.getByRole('table', { name: 'Deposit history' });
    expect(within(history).getByText('Received, advance')).toBeInTheDocument();

    await user.click(within(rows[3]).getByRole('button', { name: 'More actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Refund' }));
    const dialog = await screen.findByRole('dialog', { name: 'Refund advance' });
    await user.click(within(dialog).getByRole('button', { name: 'Refund all' }));
    await user.click(within(dialog).getByRole('button', { name: 'Refund' }));
    await waitFor(() =>
      expect(body).toMatchObject({
        kind: 'refunded',
        purpose: 'advance',
        siteCode: 'A',
        amount: 700,
      })
    );
  });

  it('adjusts an advance against dues as an advance', async () => {
    const user = userEvent.setup();
    let body: unknown;
    server.use(
      http.get(apiUrl(PATH), () => ok(withAdvance)),
      http.post(apiUrl(`${PATH}/adjust`), async ({ request }) => {
        body = await request.json();
        return ok({ deposit: entry({ kind: 'adjusted' }), payment: {} });
      })
    );
    renderSection();
    const table = await screen.findByRole('table', { name: 'Deposits' });
    await user.click(
      within(within(table).getAllByRole('row')[3]).getByRole('button', { name: 'More actions' })
    );
    await user.click(screen.getByRole('menuitem', { name: 'Adjust against dues' }));
    const dialog = await screen.findByRole('dialog', { name: 'Adjust advance against dues' });
    await user.type(within(dialog).getByLabelText(/Amount/), '300');
    await user.click(within(dialog).getByRole('button', { name: 'Adjust' }));
    await waitFor(() => expect(body).toMatchObject({ purpose: 'advance', amount: 300 }));
  });

  it('offers refund and adjust only where something is held', async () => {
    const user = userEvent.setup();
    server.use(http.get(apiUrl(PATH), () => ok(data)));
    renderSection();
    const table = await screen.findByRole('table', { name: 'Deposits' });
    const [, rowA, rowB] = within(table).getAllByRole('row');
    expect(within(rowB).queryByRole('button', { name: 'More actions' })).not.toBeInTheDocument();
    await user.click(within(rowA).getByRole('button', { name: 'More actions' }));
    expect(screen.getByRole('menuitem', { name: 'Refund' })).toBeInTheDocument();
    await user.click(screen.getByRole('menuitem', { name: 'Adjust against dues' }));
    const dialog = await screen.findByRole('dialog', { name: 'Adjust deposit against dues' });
    expect(within(dialog).getByText(/Dues/)).toHaveTextContent('₹2,000');
  });

  it('refunds from a row and posts the refund', async () => {
    const user = userEvent.setup();
    let body: unknown;
    server.use(
      http.get(apiUrl(PATH), () => ok(data)),
      http.post(apiUrl(PATH), async ({ request }) => {
        body = await request.json();
        return ok(entry({ _id: 'd3', kind: 'refunded' }));
      })
    );
    renderSection();
    const table = await screen.findByRole('table', { name: 'Deposits' });
    await user.click(
      within(within(table).getAllByRole('row')[1]).getByRole('button', { name: 'More actions' })
    );
    await user.click(screen.getByRole('menuitem', { name: 'Refund' }));
    const dialog = await screen.findByRole('dialog', { name: 'Refund deposit' });
    await user.click(within(dialog).getByRole('button', { name: 'Refund all' }));
    await user.click(within(dialog).getByRole('button', { name: 'Refund' }));
    await waitFor(() =>
      expect(body).toMatchObject({ kind: 'refunded', siteCode: 'A', amount: 10000 })
    );
  });

  it('records a deposit when asked from the page menu', async () => {
    const user = userEvent.setup();
    let body: unknown;
    server.use(
      http.get(apiUrl(PATH), () => ok(data)),
      http.post(apiUrl(PATH), async ({ request }) => {
        body = await request.json();
        return ok(entry({ _id: 'd4' }));
      })
    );
    const { onRecordOpenChange } = renderSection({ recordOpen: true });
    const dialog = await screen.findByRole('dialog', {
      name: 'Record deposit from Mehta Builders',
    });
    // The dialog focuses its first field a frame after opening
    await user.type(within(dialog).getByLabelText(/Amount/), '750');
    await user.click(within(dialog).getByRole('button', { name: 'Record deposit' }));
    await waitFor(() =>
      expect(body).toMatchObject({ kind: 'received', amount: 750, siteCode: null })
    );
    await waitFor(() => expect(onRecordOpenChange).toHaveBeenCalledWith(false));
  });

  it('deletes an entry after confirming', async () => {
    const user = userEvent.setup();
    let deleted = false;
    server.use(
      http.get(apiUrl(PATH), () => ok(data)),
      http.delete(apiUrl(`${PATH}/d1`), () => {
        deleted = true;
        return ok(null);
      })
    );
    renderSection();
    const history = await screen.findByRole('table', { name: 'Deposit history' });
    await user.click(
      within(within(history).getAllByRole('row')[1]).getByRole('button', { name: 'More actions' })
    );
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
    expect(deleted).toBe(false);
    await user.click(await screen.findByRole('button', { name: 'Delete entry' }));
    await waitFor(() => expect(deleted).toBe(true));
  });

  it('edits an entry with the site locked and its history shown', async () => {
    const user = userEvent.setup();
    let body: unknown;
    server.use(
      http.get(apiUrl(PATH), () => ok(data)),
      http.get(apiUrl('/businesses/biz-1/audit-logs/deposit/d1'), () =>
        Response.json({
          success: true,
          data: [],
          pagination: { page: 1, pageSize: 25, total: 0, totalPages: 1, hasNext: false },
        })
      ),
      http.patch(apiUrl(`${PATH}/d1`), async ({ request }) => {
        body = await request.json();
        return ok(entry({ amount: 12000 }));
      })
    );
    renderSection();
    const history = await screen.findByRole('table', { name: 'Deposit history' });
    await user.click(
      within(within(history).getAllByRole('row')[1]).getByRole('button', { name: 'More actions' })
    );
    await user.click(screen.getByRole('menuitem', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit deposit entry' });
    expect(within(dialog).getByLabelText('Site')).toBeDisabled();
    const amount = within(dialog).getByLabelText(/Amount/);
    await user.clear(amount);
    await user.type(amount, '12000');
    await user.click(within(dialog).getByRole('button', { name: 'Save entry' }));
    await waitFor(() => expect(body).toMatchObject({ amount: 12000 }));
  });

  it('shows a server error in the dialog', async () => {
    const user = userEvent.setup();
    server.use(
      http.get(apiUrl(PATH), () => ok(data)),
      http.post(apiUrl(PATH), () =>
        Response.json(
          { success: false, error: { code: 'VALIDATION_ERROR', message: 'Unknown site ZZ' } },
          { status: 400 }
        )
      )
    );
    renderSection({ recordOpen: true });
    const dialog = await screen.findByRole('dialog', {
      name: 'Record deposit from Mehta Builders',
    });
    // The dialog focuses its first field a frame after opening
    await user.type(within(dialog).getByLabelText(/Amount/), '5');
    await user.click(within(dialog).getByRole('button', { name: 'Record deposit' }));
    expect(await within(dialog).findByText('Unknown site ZZ')).toBeInTheDocument();
  });

  it('renders nothing for a party with no deposits and no agreed amount', async () => {
    let fetched = false;
    server.use(
      http.get(apiUrl(PATH), () => {
        fetched = true;
        return ok({ entries: [], summary: { sites: [], totalHeld: 0 } });
      })
    );
    renderSection();
    await waitFor(() => expect(fetched).toBe(true));
    expect(screen.queryByRole('heading', { name: 'Deposits' })).not.toBeInTheDocument();
  });
});
