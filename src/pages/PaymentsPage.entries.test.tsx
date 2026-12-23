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
];

function setup(role: string, url = '/transactions') {
  let posted: unknown;
  server.use(
    http.get(apiUrl('/businesses'), () => ok([{ _id: 'biz-1', name: 'Patel' }])),
    http.get(apiUrl('/businesses/biz-1/payments'), () => ok([])),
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
