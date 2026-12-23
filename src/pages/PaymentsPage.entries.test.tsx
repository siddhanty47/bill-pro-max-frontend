import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { Route, Routes } from 'react-router-dom';
import { PaymentsPage } from './PaymentsPage';
import { renderWithProviders, signedIn } from '../test/render';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';
import type { RootState } from '../store';

const ROWS = [
  {
    _id: 'e1',
    kind: 'expense',
    type: 'payable',
    category: 'Fuel',
    payee: 'Indian Oil',
    amount: 300,
    method: 'cash',
    accountId: 'cash1',
    date: '2026-12-10T00:00:00.000Z',
    status: 'completed',
  },
  {
    _id: 'e2',
    kind: 'expense',
    type: 'payable',
    category: 'Rent',
    amount: 9000,
    method: 'bank_transfer',
    accountId: 'bank1',
    date: '2026-12-09T00:00:00.000Z',
    status: 'completed',
  },
  {
    _id: 't1',
    kind: 'transfer',
    type: 'payable',
    amount: 1000,
    method: 'bank_transfer',
    accountId: 'cash1',
    toAccountId: 'bank1',
    date: '2026-12-08T00:00:00.000Z',
    status: 'completed',
  },
];

const ACCOUNTS = [
  {
    _id: 'cash1',
    name: 'Cash in hand',
    kind: 'cash',
    openingBalance: 0,
    openingDate: '2000-01-01',
    isActive: true,
    isDefault: true,
    balance: 0,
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

function setup(role: string, url = '/transactions', rows: unknown[] = []) {
  let posted: unknown;
  server.use(
    http.get(apiUrl('/businesses'), () => ok([{ _id: 'biz-1', name: 'Patel' }])),
    http.get(apiUrl('/businesses/biz-1/payments'), () => ok(rows)),
    http.get(apiUrl('/businesses/biz-1/bills'), () => ok([])),
    http.get(apiUrl('/businesses/biz-1/parties'), () => ok([])),
    http.get(apiUrl('/businesses/biz-1/accounts'), () => ok(ACCOUNTS)),
    http.get(apiUrl('/businesses/biz-1/members'), () =>
      ok([{ _id: 'm1', businessId: 'biz-1', userId: 'u1', email: 'a@x.in', role }])
    ),
    http.post(apiUrl('/businesses/biz-1/payments/entries'), async ({ request }) => {
      posted = await request.json();
      return ok({ _id: 'e1', kind: 'expense' });
    })
  );
  const base = signedIn('biz-1');
  renderWithProviders(
    <Routes>
      <Route path="/transactions" element={<PaymentsPage />} />
    </Routes>,
    {
      route: url,
      preloadedState: {
        ...base,
        auth: { ...(base.auth as RootState['auth']), user: { id: 'u1' } as never },
      },
    }
  );
  return { posted: () => posted };
}

const openMenu = async () => {
  await userEvent.click(await screen.findByRole('button', { name: 'New entry' }));
};

describe('Transactions: new entries', () => {
  it('lists every entry kind for the owner and saves an expense with a toast', async () => {
    const user = userEvent.setup();
    const { posted } = setup('owner');
    await openMenu();
    const items = screen.getAllByRole('menuitem').map(i => i.textContent);
    expect(items).toEqual(['Expense', 'Other income', 'Owner money', 'Transfer']);

    await user.click(screen.getByRole('menuitem', { name: 'Expense' }));
    const dialog = await screen.findByRole('dialog', { name: 'New expense' });
    const form = within(dialog);
    await user.selectOptions(form.getByLabelText(/Category/), 'Fuel');
    await user.type(form.getByLabelText(/Amount/), '300');
    await waitFor(() => expect(form.getByLabelText('Account')).toHaveValue('cash1'));
    await user.click(screen.getByRole('button', { name: 'Save expense' }));

    await waitFor(() =>
      expect(posted()).toMatchObject({
        kind: 'expense',
        category: 'Fuel',
        amount: 300,
        accountId: 'cash1',
      })
    );
    expect(await screen.findByText('Expense saved')).toBeInTheDocument();
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
  });

  it('hides owner money from a manager', async () => {
    setup('manager');
    await openMenu();
    expect(screen.queryByRole('menuitem', { name: 'Owner money' })).not.toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Transfer' })).toBeInTheDocument();
  });

  it.each(['viewer', 'staff'])('shows no menu to %s', async role => {
    setup(role);
    await screen.findByRole('heading', { name: 'Transactions' });
    await waitFor(() => expect(screen.queryByRole('button', { name: 'New entry' })).toBeNull());
  });

  it('opens the expense form from ?new=expense', async () => {
    setup('accountant', '/transactions?new=expense');
    expect(await screen.findByRole('dialog', { name: 'New expense' })).toBeInTheDocument();
  });
});

describe('Transactions: entries in the list', () => {
  const table = () => screen.getByRole('table', { name: 'Transactions' });

  it('names an expense by category and payee, a transfer by its accounts', async () => {
    setup('owner', '/transactions', ROWS);
    await screen.findByRole('table', { name: 'Transactions' });
    expect(await within(table()).findByText('Fuel · Indian Oil')).toBeInTheDocument();
    expect(within(table()).getByText('Rent')).toBeInTheDocument();
    expect(within(table()).getByText('Cash in hand → Bank')).toBeInTheDocument();
  });

  it('filters expenses by category', async () => {
    const user = userEvent.setup();
    setup('owner', '/transactions', ROWS);
    await screen.findByRole('table', { name: 'Transactions' });
    await within(table()).findByText('Fuel · Indian Oil');
    expect(screen.queryByLabelText('Category')).not.toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Type'), 'expense');
    await user.selectOptions(screen.getByLabelText('Category'), 'Rent');
    expect(within(table()).queryByText('Fuel · Indian Oil')).not.toBeInTheDocument();
    expect(within(table()).getByText('Rent')).toBeInTheDocument();
  });
});

describe('Transactions: salary rows', () => {
  const SALARY = {
    _id: 's1',
    businessId: 'biz-1',
    type: 'payable',
    kind: 'salary',
    employeeId: 'emp1',
    salaryMonth: '2026-11',
    payee: 'Ramesh',
    amount: 8000,
    method: 'cash',
    accountId: 'cash1',
    date: '2026-11-30T00:00:00.000Z',
    status: 'completed',
  };

  it('names a salary by employee and month, and an advance as such', async () => {
    setup('accountant', '/transactions', [
      SALARY,
      { ...SALARY, _id: 's2', salaryAdvance: true, amount: 2000 },
    ]);
    const table = await screen.findByRole('table', { name: 'Transactions' });
    expect(await within(table).findByText('Ramesh · November 2026')).toBeInTheDocument();
    expect(within(table).getByText('Ramesh · advance, November 2026')).toBeInTheDocument();
  });
});
