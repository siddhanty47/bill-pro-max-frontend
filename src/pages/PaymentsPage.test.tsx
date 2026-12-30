import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { Route, Routes, useLocation } from 'react-router-dom';
import { PaymentsPage } from './PaymentsPage';
import { renderWithProviders, signedIn } from '../test/render';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';
import * as download from '../utils/download';
import type { Party, Payment } from '../types';

const payment = (over: Partial<Payment>) =>
  ({
    _id: 'pay1',
    type: 'receivable',
    partyId: 'p1',
    amount: 184200,
    method: 'bank_transfer',
    reference: 'UTR123',
    date: '2020-05-04T00:00:00.000Z',
    status: 'completed',
    ...over,
  }) as unknown as Payment;

const defaults = [
  payment({}),
  payment({
    _id: 'pay2',
    type: 'payable',
    partyId: 'p2',
    amount: 99.5,
    method: 'cash',
    reference: undefined,
  }),
  payment({ _id: 'pay3', method: 'upi', reference: 'REF-9', status: 'pending', amount: 1000 }),
];

function useApi(rows: Payment[] = defaults) {
  server.use(
    http.get(apiUrl('/businesses'), () => ok([{ _id: 'biz-1', name: 'Patel Scaffold Co.' }])),
    http.get(apiUrl('/businesses/biz-1/payments'), () => ok(rows)),
    http.get(apiUrl('/businesses/biz-1/bills'), () => ok([])),
    http.get(apiUrl('/businesses/biz-1/parties'), () =>
      ok([
        {
          _id: 'p1',
          name: 'Mehta Builders',
          isActive: true,
          roles: ['client'],
          agreements: [],
          sites: [],
        },
        {
          _id: 'p2',
          name: 'Om Constructions',
          isActive: true,
          roles: ['client'],
          agreements: [],
          sites: [],
        },
      ] as unknown as Party[])
    )
  );
}

function Where() {
  return <div data-testid="where">{useLocation().pathname}</div>;
}

function renderPage() {
  return renderWithProviders(
    <Routes>
      <Route path="/" element={<PaymentsPage />} />
      <Route path="*" element={<Where />} />
    </Routes>,
    { preloadedState: signedIn() }
  );
}

const rowRefs = () =>
  within(screen.getByRole('table'))
    .getAllByRole('row')
    .slice(1)
    .map(r => within(r).getAllByRole('cell')[6].textContent);

describe('PaymentsPage', () => {
  it('shows a spinner while loading', () => {
    useApi();
    renderPage();
    expect(screen.getByText('Loading payments…')).toBeInTheDocument();
  });

  it('lists payments with formatted fields', async () => {
    useApi();
    renderPage();
    const table = await screen.findByRole('table');
    expect(rowRefs()).toEqual(['UTR123', '—', 'REF-9']);
    const row = within(table).getAllByRole('row')[1];
    expect(within(row).getByText('4 May 2020')).toBeInTheDocument();
    expect(within(row).getByText('Receipt')).toBeInTheDocument();
    expect(within(row).getByText('Mehta Builders')).toBeInTheDocument();
    expect(within(row).getByText('₹1,84,200')).toBeInTheDocument();
    expect(within(row).getByText('Bank transfer')).toBeInTheDocument();
    expect(within(row).getByText('Completed')).toBeInTheDocument();
    expect(within(within(table).getAllByRole('row')[2]).getByText('₹99.50')).toBeInTheDocument();
    expect(
      within(within(table).getAllByRole('row')[2]).getByText('Client payout')
    ).toBeInTheDocument();
  });

  it('labels a payment made from a deposit', async () => {
    useApi([payment({ depositId: 'd1', method: 'other', reference: 'Deposit adjustment' })]);
    renderPage();
    const table = await screen.findByRole('table');
    expect(
      within(within(table).getAllByRole('row')[1]).getByText('Deposit adjusted')
    ).toBeInTheDocument();
  });

  it("shows this financial year's completed payments received, paid out and the net", async () => {
    const today = new Date().toISOString();
    useApi([
      payment({ _id: 'a', amount: 184200, date: today }),
      payment({ _id: 'b', type: 'payable', amount: 99.5, date: today }),
      payment({ _id: 'c', amount: 1000, date: today, status: 'pending' }),
      payment({ _id: 'd', amount: 5000 }), // 2020: an earlier year
    ]);
    renderPage();
    await screen.findByRole('table');
    const value = (label: string) => screen.getByText(label).nextElementSibling as HTMLElement;
    expect(within(value('Received this FY')).getByTitle('₹1,84,200')).toBeInTheDocument();
    expect(within(value('Paid out this FY')).getByTitle('₹99.50')).toBeInTheDocument();
    expect(within(value('Net profit / loss')).getByTitle('₹1,84,100.50')).toBeInTheDocument();
    // Money in green, money out red, net by its sign.
    expect(value('Received this FY')).toHaveClass('tone-positive');
    expect(value('Paid out this FY')).toHaveClass('tone-negative');
    expect(value('Net profit / loss')).toHaveClass('tone-positive');
  });

  it('shows a loss in red', async () => {
    const today = new Date().toISOString();
    useApi([
      payment({ amount: 100, date: today }),
      payment({ _id: 'b', type: 'payable', amount: 300, date: today }),
    ]);
    renderPage();
    await screen.findByRole('table');
    const net = screen.getByText('Net profit / loss').nextElementSibling as HTMLElement;
    expect(within(net).getByTitle('-₹200')).toBeInTheDocument();
    expect(net).toHaveClass('tone-negative');
  });

  /** An ISO time `months` IST months back from now, on the 10th */
  const monthsBack = (months: number) => {
    const wall = new Date(Date.now() + 330 * 60 * 1000);
    return new Date(Date.UTC(wall.getUTCFullYear(), wall.getUTCMonth() - months, 10)).toISOString();
  };

  it('shows this month against last month from the same payments, paid out going down as good news', async () => {
    useApi([
      payment({ _id: 'a', amount: 12000, date: monthsBack(0) }),
      payment({ _id: 'b', amount: 10000, date: monthsBack(1) }),
      payment({
        _id: 'c',
        type: 'payable',
        amount: 4000,
        date: monthsBack(0),
        purchaseId: 'pur1',
      } as Partial<Payment>),
      payment({ _id: 'd', type: 'payable', amount: 5000, date: monthsBack(1) }),
    ]);
    renderPage();
    const bar = await screen.findByRole('region', { name: 'This month' });
    const received = within(bar).getByText('Received').parentElement!;
    expect(received).toHaveTextContent('₹12,000');
    expect(received).toHaveTextContent('up 20% vs last month');
    expect(
      within(received)
        .getByText(/20% vs last month/)
        .closest('[data-tone]')
    ).toHaveAttribute('data-tone', 'positive');
    const paid = within(bar).getByText('Paid out').parentElement!;
    expect(paid).toHaveTextContent('₹4,000');
    expect(paid).toHaveTextContent('down 20% vs last month');
    expect(
      within(paid)
        .getByText(/20% vs last month/)
        .closest('[data-tone]')
    ).toHaveAttribute('data-tone', 'positive');
  });

  it('shows no change when last month had nothing, and a rise in paid out as bad news', async () => {
    useApi([
      payment({ _id: 'a', amount: 500, date: monthsBack(0) }),
      payment({ _id: 'b', type: 'payable', amount: 300, date: monthsBack(0) }),
      payment({ _id: 'c', type: 'payable', amount: 100, date: monthsBack(1) }),
    ]);
    renderPage();
    const bar = await screen.findByRole('region', { name: 'This month' });
    const received = within(bar).getByText('Received').parentElement!;
    expect(received).toHaveTextContent('₹500');
    expect(received).not.toHaveTextContent('vs last month');
    const paid = within(bar).getByText('Paid out').parentElement!;
    expect(
      within(paid)
        .getByText(/200% vs last month/)
        .closest('[data-tone]')
    ).toHaveAttribute('data-tone', 'negative');
  });

  it('leaves out the month bar when this and last month had no payments', async () => {
    useApi();
    renderPage();
    await screen.findByRole('table');
    expect(screen.queryByRole('region', { name: 'This month' })).not.toBeInTheDocument();
  });

  it('sorts by date and amount; phones drop day headings when not by date', async () => {
    useApi([
      payment({ _id: 'a', reference: 'R-1', amount: 20, date: '2020-11-16T00:00:00.000Z' }),
      payment({ _id: 'b', reference: 'R-2', amount: 100, date: '2020-11-15T00:00:00.000Z' }),
      payment({ _id: 'c', reference: 'R-3', amount: 5, date: '2020-11-14T00:00:00.000Z' }),
    ]);
    const { user } = renderPage();
    await screen.findAllByText('R-1');
    const phone = () => screen.getByRole('list', { name: 'Transactions' });
    const sort = screen.getByRole('combobox', { name: 'Sort' });
    await user.selectOptions(sort, 'Oldest first');
    expect(rowRefs()).toEqual(['R-3', 'R-2', 'R-1']);
    expect(within(phone()).getByText('14 Nov 2020')).toBeInTheDocument();
    const row = () => within(phone()).getByText('R-3').closest('li')!;
    expect(row()).not.toHaveTextContent('14 Nov 2020');
    await user.selectOptions(sort, 'Amount high to low');
    expect(rowRefs()).toEqual(['R-2', 'R-1', 'R-3']);
    expect(row()).toHaveTextContent('14 Nov 2020');
  });

  it('sorts by the party and method headings', async () => {
    useApi();
    const { user } = renderPage();
    const table = await screen.findByRole('table');
    await within(table).findByText('Om Constructions');
    const parties = () =>
      within(table)
        .getAllByText(/Mehta Builders|Om Constructions/)
        .map(e => e.textContent);
    await user.click(within(table).getByRole('button', { name: 'Party' }));
    expect(parties()).toEqual(['Mehta Builders', 'Mehta Builders', 'Om Constructions']);
    await user.click(within(table).getByRole('button', { name: 'Party' }));
    expect(parties()[0]).toBe('Om Constructions');
    // Shown as Bank transfer, Cash, UPI
    await user.click(within(table).getByRole('button', { name: 'Method' }));
    expect(parties()).toEqual(['Mehta Builders', 'Om Constructions', 'Mehta Builders']);
  });

  it('filters by type and method', async () => {
    useApi();
    const { user } = renderPage();
    await screen.findByRole('table');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Type' }), 'payout');
    expect(rowRefs()).toEqual(['—']);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Type' }), '');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Method' }), 'upi');
    expect(rowRefs()).toEqual(['REF-9']);
  });

  it('searches by party and reference', async () => {
    useApi();
    const { user } = renderPage();
    await screen.findByRole('table');
    const search = screen.getByRole('searchbox', { name: 'Search payments' });
    await user.type(search, 'om cons');
    expect(rowRefs()).toEqual(['—']);
    await user.clear(search);
    await user.type(search, 'ref-9');
    expect(rowRefs()).toEqual(['REF-9']);
  });

  it('focuses search on /', async () => {
    useApi();
    renderPage();
    await screen.findByRole('table');
    fireEvent.keyDown(document, { code: 'Slash', key: '/' });
    expect(screen.getByRole('searchbox', { name: 'Search payments' })).toHaveFocus();
  });

  it('navigates to the payment on row click', async () => {
    useApi();
    const { user } = renderPage();
    const table = await screen.findByRole('table');
    await user.click(within(table).getByText('REF-9'));
    expect(screen.getByTestId('where')).toHaveTextContent('/transactions/pay3');
  });

  it('opens the record payment modal', async () => {
    useApi();
    const { user } = renderPage();
    await screen.findByRole('table');
    await user.click(screen.getByRole('button', { name: /Record payment/ }));
    expect(await screen.findByRole('dialog', { name: 'Record payment' })).toBeInTheDocument();
  });

  it('shows an empty state whose action opens the record payment modal', async () => {
    useApi([]);
    const { user } = renderPage();
    expect(await screen.findByText('No payments yet')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: /Record payment/ })[1]);
    expect(await screen.findByRole('dialog', { name: 'Record payment' })).toBeInTheDocument();
  });

  it('renders the phone list with amount, party, type, date and method', async () => {
    useApi();
    renderPage();
    await screen.findByRole('table');
    const list = screen.getByRole('list', { name: 'Transactions' });
    const item = within(list).getAllByRole('listitem')[1];
    expect(within(item).getByText(/₹99\.50/)).toBeInTheDocument();
    expect(within(item).getByText('Om Constructions')).toBeInTheDocument();
    expect(item).toHaveTextContent(/Client payout · Cash/);
    expect(within(list).getByText('4 May 2020')).toBeInTheDocument();
    const withRef = within(list).getAllByRole('listitem')[0];
    expect(within(withRef).getByText('UTR123')).toHaveClass('mono');
  });

  it('shows an error and retries', async () => {
    useApi();
    let calls = 0;
    server.use(
      http.get(apiUrl('/businesses/biz-1/payments'), () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.json({ success: false, message: 'Boom' }, { status: 500 })
          : ok(defaults);
      })
    );
    const { user } = renderPage();
    await user.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(calls).toBe(2);
  });

  it('shows a filtered-empty state', async () => {
    useApi();
    const { user } = renderPage();
    await screen.findByRole('table');
    await user.type(screen.getByRole('searchbox', { name: 'Search payments' }), 'zzz');
    expect(screen.getByText('No payments match these filters')).toBeInTheDocument();
  });

  describe('bulk export', () => {
    afterEach(() => vi.restoreAllMocks());
    const bar = () => screen.queryByRole('region', { name: 'Bulk actions' });
    const selectAll = (user: ReturnType<typeof renderPage>['user']) =>
      user.click(screen.getByRole('checkbox', { name: 'Select all on this page' }));
    const saved = () => {
      const save = vi.spyOn(download, 'saveBlob').mockImplementation(() => {});
      return async () => {
        const [blob, name] = save.mock.calls[0];
        return { name, text: await (blob as Blob).text() };
      };
    };

    it('exports the selected payments with the table columns, amounts as numbers', async () => {
      useApi();
      const read = saved();
      const { user } = renderPage();
      await screen.findByRole('table');
      expect(bar()).not.toBeInTheDocument();
      await selectAll(user);
      expect(bar()).toHaveTextContent('3 payments selected');
      expect(within(bar()!).queryByRole('button', { name: /Delete/ })).toBeNull();
      await user.click(within(bar()!).getByRole('button', { name: 'Export 3 to CSV' }));
      const { name, text } = await read();
      expect(name).toMatch(/^payments-\d{4}-\d{2}-\d{2}\.csv$/);
      expect(text.split('\r\n')).toEqual([
        'Date,Type,Party,Amount,Method,Reference,Status',
        '2020-05-04,Receipt,Mehta Builders,184200,Bank transfer,UTR123,Completed',
        '2020-05-04,Client payout,Om Constructions,99.5,Cash,,Completed',
        '2020-05-04,Receipt,Mehta Builders,1000,UPI,REF-9,Pending',
      ]);
    });

    it('exports only the ticked rows and names checkboxes by amount and date', async () => {
      useApi();
      const read = saved();
      const { user } = renderPage();
      await screen.findByRole('table');
      await user.click(
        within(screen.getByRole('table')).getByRole('checkbox', {
          name: 'Select payment of ₹99.50 on 4 May 2020',
        })
      );
      expect(bar()).toHaveTextContent('1 payment selected');
      await user.click(within(bar()!).getByRole('button', { name: 'Export 1 to CSV' }));
      const { text } = await read();
      expect(text.split('\r\n')).toHaveLength(2);
      expect(text).toContain('Om Constructions,99.5');
    });

    const thirty = Array.from({ length: 30 }, (_, i) =>
      payment({ _id: `m${i}`, reference: `R-${i + 1}` })
    );

    it('select-all covers only the 25 payments on the page; a page change clears it', async () => {
      useApi(thirty);
      const { user } = renderPage();
      await screen.findByRole('table');
      await user.click(screen.getByRole('button', { name: 'Select' }));
      await user.click(screen.getByRole('button', { name: 'Select all on this page' }));
      expect(bar()).toHaveTextContent('25 payments selected');
      const nav = screen.getByRole('navigation', { name: 'Transactions pages' });
      await user.click(within(nav).getByRole('button', { name: 'Page 2' }));
      expect(bar()).not.toBeInTheDocument();
      expect(rowRefs()).toEqual(['R-26', 'R-27', 'R-28', 'R-29', 'R-30']);
    });

    it('opens a payment from page 2', async () => {
      useApi(thirty);
      const { user } = renderPage();
      await screen.findByRole('table');
      const nav = screen.getByRole('navigation', { name: 'Transactions pages' });
      await user.click(within(nav).getByRole('button', { name: 'Page 2' }));
      await user.click(within(screen.getByRole('table')).getByText('R-27'));
      expect(screen.getByTestId('where')).toHaveTextContent('/transactions/m26');
    });

    it('clears the selection when a filter changes', async () => {
      useApi();
      const { user } = renderPage();
      await screen.findByRole('table');
      await selectAll(user);
      await user.selectOptions(screen.getByRole('combobox', { name: 'Type' }), 'payout');
      await waitFor(() => expect(bar()).not.toBeInTheDocument());
    });
  });

  it('offers the collections register from a Reports menu when the role can run it', async () => {
    useApi();
    server.use(
      http.get(apiUrl('/businesses/biz-1/reports/catalog'), () =>
        ok([{ type: 'collections-register', title: 'C', description: '', category: 'payments' }])
      )
    );
    const { user } = renderPage();
    await user.click(await screen.findByRole('button', { name: 'Reports' }));
    await user.click(screen.getByRole('menuitem', { name: 'Collections register' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/reports/collections-register');
  });
});

describe('PaymentsPage home-screen shortcut', () => {
  it('records money marked as an advance in the party deposits', async () => {
    useApi();
    let body: unknown;
    server.use(
      http.post(apiUrl('/businesses/biz-1/payments/allocation-preview'), () =>
        ok({ rows: [], unapplied: 0 })
      ),
      http.post(apiUrl('/businesses/biz-1/parties/p1/deposits'), async ({ request }) => {
        body = await request.json();
        return ok({ _id: 'd1' });
      })
    );
    const { user } = renderPage();
    await screen.findByRole('table');
    await user.click(screen.getByRole('button', { name: /Record payment/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Record payment' });
    await user.type(within(dialog).getByPlaceholderText(/party code/i), 'Meh');
    await user.click(await screen.findByRole('option', { name: /Mehta Builders/ }));
    await user.type(within(dialog).getByLabelText(/^amount/i), '5000');
    await user.click(within(dialog).getByRole('radio', { name: 'Advance' }));
    await user.click(within(dialog).getByRole('button', { name: 'Record payment' }));
    await waitFor(() =>
      expect(body).toMatchObject({ kind: 'received', purpose: 'advance', amount: 5000 })
    );
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Record payment' })).not.toBeInTheDocument()
    );
  });

  it('opens record payment dialog from ?new=1', async () => {
    useApi();
    renderWithProviders(<PaymentsPage />, { preloadedState: signedIn(), route: '/payments?new=1' });
    expect(await screen.findByRole('dialog', { name: 'Record payment' })).toBeInTheDocument();
  });
});
