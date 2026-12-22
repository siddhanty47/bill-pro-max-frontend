import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { PaymentsPage } from './PaymentsPage';
import { renderWithProviders, signedIn } from '../test/render';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';
import type { Account, Party, Payment } from '../types';

const payment = (over: Partial<Payment>) =>
  ({
    _id: 'pay1',
    type: 'receivable',
    kind: 'receipt',
    partyId: 'p1',
    amount: 500,
    method: 'cash',
    date: '2026-05-04T00:00:00.000Z',
    status: 'completed',
    accountId: 'cash1',
    ...over,
  }) as unknown as Payment;

const ROWS = [
  payment({}),
  payment({ _id: 'pay2', type: 'payable', kind: 'payout', accountId: 'bank1', amount: 99 }),
  // Saved before kinds existed
  payment({ _id: 'pay3', kind: undefined, accountId: undefined, amount: 70 }),
];
const ACCOUNTS: Account[] = [
  {
    _id: 'cash1',
    name: 'Cash in hand',
    kind: 'cash',
    openingBalance: 0,
    openingDate: '2000-01-01',
    isActive: true,
    isDefault: true,
    balance: 1300,
  },
  {
    _id: 'bank1',
    name: 'Bank',
    kind: 'bank',
    openingBalance: 0,
    openingDate: '2000-01-01',
    isActive: true,
    isDefault: true,
    balance: 0,
  },
];

function useApi(accounts: 'ok' | 'forbidden' = 'ok') {
  server.use(
    http.get(apiUrl('/businesses'), () => ok([{ _id: 'biz-1', name: 'Patel Scaffold Co.' }])),
    http.get(apiUrl('/businesses/biz-1/payments'), () => ok(ROWS)),
    http.get(apiUrl('/businesses/biz-1/bills'), () => ok([])),
    http.get(apiUrl('/businesses/biz-1/parties'), () =>
      ok([
        { _id: 'p1', name: 'Mehta Builders', isActive: true, roles: ['client'], sites: [] },
      ] as unknown as Party[])
    ),
    http.get(apiUrl('/businesses/biz-1/accounts'), () =>
      accounts === 'ok'
        ? ok(ACCOUNTS)
        : HttpResponse.json({ success: false, error: { message: 'no' } }, { status: 403 })
    )
  );
}

const render = () => renderWithProviders(<PaymentsPage />, { preloadedState: signedIn() });

describe('PaymentsPage accounts', () => {
  it('shows each account balance', async () => {
    useApi();
    render();
    const strip = await screen.findByRole('region', { name: 'Balance' });
    expect(within(strip).getByText('Cash in hand')).toBeInTheDocument();
    expect(within(strip).getByTitle('₹1,300')).toBeInTheDocument();
    expect(within(strip).getAllByText('Bank')).toHaveLength(2);
  });

  it('shows no balances to users who cannot read accounts', async () => {
    useApi('forbidden');
    render();
    await screen.findByRole('table');
    expect(screen.queryByRole('region', { name: 'Balance' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Account')).not.toBeInTheDocument();
  });

  it('labels each row with its kind and account, old rows included', async () => {
    useApi();
    render();
    const table = await screen.findByRole('table');
    const rows = within(table).getAllByRole('row').slice(1);
    expect(within(rows[0]).getByText('Receipt')).toBeInTheDocument();
    expect(await within(rows[0]).findByText('Cash in hand')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Client payout')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Bank')).toBeInTheDocument();
    expect(within(rows[2]).getByText('Receipt')).toBeInTheDocument();
  });

  it('filters by kind and by account', async () => {
    useApi();
    const { user } = render();
    const table = await screen.findByRole('table');
    await user.selectOptions(screen.getByLabelText('Type'), 'payout');
    expect(within(table).getAllByRole('row')).toHaveLength(2);
    await user.selectOptions(screen.getByLabelText('Type'), '');
    await user.selectOptions(await screen.findByLabelText('Account'), 'cash1');
    expect(within(table).getAllByRole('row')).toHaveLength(2);
  });
});
