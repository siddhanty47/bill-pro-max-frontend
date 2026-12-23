import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { Route, Routes } from 'react-router-dom';
import { PaymentDetailPage } from './PaymentDetailPage';
import { renderWithProviders, signedIn } from '../test/render';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';
import type { RootState } from '../store';

const ACCOUNTS = [
  { _id: 'cash1', name: 'Cash in hand', kind: 'cash', isActive: true, isDefault: true },
  { _id: 'bank1', name: 'Bank', kind: 'bank', isActive: true, isDefault: true },
].map(a => ({ ...a, openingBalance: 0, openingDate: '2000-01-01', balance: 0 }));

const EXPENSE = {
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
  createdAt: '2026-12-10T00:00:00.000Z',
  updatedAt: '2026-12-10T00:00:00.000Z',
};

function withUser(userId?: string) {
  const base = signedIn();
  if (!userId) return base;
  return { ...base, auth: { ...(base.auth as RootState['auth']), user: { id: userId } as never } };
}

function setup(entry: Record<string, unknown>, userId?: string) {
  let patched: unknown;
  server.use(
    http.get(apiUrl('/businesses'), () => ok([{ _id: 'biz-1', name: 'Patel' }])),
    http.get(apiUrl('/businesses/biz-1/parties'), () => ok([])),
    http.get(apiUrl('/businesses/biz-1/accounts'), () => ok(ACCOUNTS)),
    http.get(apiUrl(`/businesses/biz-1/payments/${String(entry._id)}`), () => ok(entry)),
    http.patch(
      apiUrl(`/businesses/biz-1/payments/entries/${String(entry._id)}`),
      async ({ request }) => {
        patched = await request.json();
        return ok({ ...entry, ...(patched as object) });
      }
    )
  );
  renderWithProviders(
    <Routes>
      <Route path="/transactions/:paymentId" element={<PaymentDetailPage />} />
    </Routes>,
    { preloadedState: withUser(userId), route: `/transactions/${String(entry._id)}` }
  );
  return { patched: () => patched };
}

describe('PaymentDetailPage: entries', () => {
  it('shows an expense’s category and edits it through the entry form', async () => {
    const user = userEvent.setup();
    const { patched } = setup(EXPENSE);
    expect((await screen.findAllByText('Fuel')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Indian Oil').length).toBeGreaterThan(0);

    await user.click(screen.getAllByRole('button', { name: 'Edit' })[0]);
    const dialog = await screen.findByRole('dialog', { name: 'Edit expense' });
    const form = within(dialog);
    expect(form.getByLabelText(/Category/)).toHaveValue('Fuel');
    await user.clear(form.getByLabelText(/Amount/));
    await user.type(form.getByLabelText(/Amount/), '450');
    await user.click(form.getByRole('button', { name: 'Save expense' }));
    await waitFor(() => expect(patched()).toMatchObject({ amount: 450, category: 'Fuel' }));
  });

  it('shows a transfer’s accounts', async () => {
    setup({
      ...EXPENSE,
      _id: 't1',
      kind: 'transfer',
      category: undefined,
      payee: undefined,
      toAccountId: 'bank1',
    });
    expect((await screen.findAllByText('Cash in hand')).length).toBeGreaterThan(0);
    expect(screen.getByText('From')).toBeInTheDocument();
    expect(screen.getByText('To')).toBeInTheDocument();
    expect(screen.getAllByText('Bank').length).toBeGreaterThan(0);
  });
});

describe('PaymentDetailPage: salary', () => {
  const SALARY = {
    ...EXPENSE,
    _id: 's1',
    kind: 'salary',
    category: undefined,
    payee: 'Ramesh',
    employeeId: 'emp1',
    salaryMonth: '2026-11',
    salaryAdvance: true,
    amount: 2000,
  };

  function asRole(role: string) {
    server.use(
      http.get(apiUrl('/businesses/biz-1/members'), () =>
        ok([{ _id: 'm1', businessId: 'biz-1', userId: 'u1', email: 'a@x.in', role }])
      )
    );
  }

  it('shows the salary, locked to the employee month, with a link for a manager', async () => {
    asRole('manager');
    setup(SALARY, 'u1');
    const section = (await screen.findByRole('heading', { name: 'Salary' })).closest('section')!;
    expect(within(section).getByText('November 2026')).toBeInTheDocument();
    expect(within(section).getByText('Yes')).toBeInTheDocument();
    expect(await within(section).findByText('Cash in hand')).toBeInTheDocument();
    const link = await within(section).findByRole('link', { name: 'Ramesh' });
    expect(link).toHaveAttribute('href', '/team/employees/emp1?tab=salary&month=2026-11');
    expect(
      screen.getAllByText("Paid from the employee's salary: change it from the employee's month")
        .length
    ).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: /Delete/ })).not.toBeInTheDocument();
  });

  it('shows the employee as plain text to an accountant', async () => {
    asRole('accountant');
    setup(SALARY, 'u1');
    const section = (await screen.findByRole('heading', { name: 'Salary' })).closest('section')!;
    expect(within(section).getByText('Ramesh')).toBeInTheDocument();
    expect(within(section).queryByRole('link', { name: 'Ramesh' })).not.toBeInTheDocument();
  });
});
