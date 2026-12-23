import { beforeEach, describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';
import { renderWithProviders, signedIn } from '../../test/render';
import { SalaryPayments } from './SalaryPayments';
import type { Account, Payment, SalaryMonth } from '../../types';

const BASE = '/businesses/biz-1/employees/e1/salary';

const ACCOUNTS: Account[] = [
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

const pay = (over: Partial<Payment> = {}): Payment =>
  ({
    _id: 'p1',
    businessId: 'biz-1',
    type: 'payable',
    kind: 'salary',
    employeeId: 'e1',
    salaryMonth: '2026-11',
    amount: 2000,
    currency: 'INR',
    method: 'cash',
    accountId: 'cash1',
    date: '2026-11-30T00:00:00.000Z',
    status: 'completed',
    createdAt: '2026-11-30T00:00:00.000Z',
    updatedAt: '2026-11-30T00:00:00.000Z',
    ...over,
  }) as Payment;

const month = (over: Partial<SalaryMonth> = {}): SalaryMonth => ({
  month: '2026-11',
  earned: 10800,
  carriedIn: 0,
  paid: 2000,
  due: 8800,
  carriedOut: 0,
  status: 'part_paid',
  payments: [pay()],
  ...over,
});

function useApi(data: SalaryMonth = month()) {
  const posts: unknown[] = [];
  const patches: unknown[] = [];
  const deletes: string[] = [];
  server.use(
    http.get(apiUrl('/businesses'), () => ok([{ _id: 'biz-1', name: 'Patel' }])),
    http.get(apiUrl('/businesses/biz-1/accounts'), () => ok(ACCOUNTS)),
    http.get(apiUrl(BASE), () => ok(data)),
    http.post(apiUrl(`${BASE}/payments`), async ({ request }) => {
      posts.push(await request.json());
      return HttpResponse.json({ success: true, data: pay({ _id: 'p2' }) }, { status: 201 });
    }),
    http.patch(apiUrl(`${BASE}/payments/:id`), async ({ request }) => {
      patches.push(await request.json());
      return ok(pay());
    }),
    http.delete(apiUrl('/businesses/biz-1/payments/:id'), ({ params }) => {
      deletes.push(String(params.id));
      return ok({ id: params.id });
    })
  );
  return { posts, patches, deletes };
}

function setup(canPay = true) {
  renderWithProviders(
    <SalaryPayments employeeId="e1" month="2026-11" monthLabel="November 2026" canPay={canPay} />,
    { preloadedState: signedIn() }
  );
}

beforeEach(() => localStorage.clear());

describe('SalaryPayments', () => {
  it('shows the month status and its facts', async () => {
    useApi(month({ carriedIn: 1500 }));
    setup();
    expect(await screen.findByText('Part paid')).toBeInTheDocument();
    const status = screen.getByRole('heading', { name: 'Salary status' }).closest('section')!;
    expect(within(status).getByText('Earned')).toBeInTheDocument();
    expect(within(status).getByText('₹10,800')).toHaveClass('mono');
    expect(within(status).getByText('Carried from last month')).toBeInTheDocument();
    expect(within(status).getByText('₹8,800')).toBeInTheDocument();
  });

  it('hides the carried line when nothing carried in and labels a due month', async () => {
    useApi(month({ status: 'due', paid: 0, due: 10800, payments: [] }));
    setup();
    await screen.findByText('No salary paid this month');
    // The chip and the Due fact
    expect(screen.getAllByText('Due')).toHaveLength(2);
    expect(screen.queryByText('Carried from last month')).not.toBeInTheDocument();
    expect(screen.getByText('No salary paid this month')).toBeInTheDocument();
  });

  it('pays the amount due for the month', async () => {
    const user = userEvent.setup();
    const { posts } = useApi();
    setup();
    await user.click(await screen.findByRole('button', { name: 'Pay salary' }));
    const dialog = await screen.findByRole('dialog', { name: 'Pay salary · November 2026' });
    expect(within(dialog).getByLabelText(/^Amount/)).toHaveValue(8800);
    await waitFor(() => expect(within(dialog).getByLabelText('Account')).toHaveValue('cash1'));
    await user.click(within(dialog).getByRole('button', { name: 'Save salary' }));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toMatchObject({ month: '2026-11', amount: 8800, accountId: 'cash1' });
    expect(posts[0]).not.toHaveProperty('advance');
    expect(await screen.findByText('Salary saved')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('disables Pay salary with a reason when nothing is due', async () => {
    useApi(month({ status: 'paid', paid: 10800, due: 0 }));
    setup();
    const button = await screen.findByRole('button', { name: 'Pay salary' });
    expect(button).toBeDisabled();
    expect(screen.getByText('Nothing due')).toBeInTheDocument();
  });

  it('records an advance that starts empty', async () => {
    const user = userEvent.setup();
    const { posts } = useApi();
    setup();
    await user.click(await screen.findByRole('button', { name: 'Salary advance' }));
    const dialog = await screen.findByRole('dialog', { name: 'Salary advance · November 2026' });
    const amount = within(dialog).getByLabelText(/^Amount/);
    expect(amount).toHaveValue(null);
    await user.type(amount, '3000');
    await waitFor(() => expect(within(dialog).getByLabelText('Account')).toHaveValue('cash1'));
    await user.click(within(dialog).getByRole('button', { name: 'Save advance' }));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toMatchObject({ month: '2026-11', amount: 3000, advance: true });
    expect(await screen.findByText('Advance saved')).toBeInTheDocument();
  });

  it('lists the payments with an Advance chip, and edits one', async () => {
    const user = userEvent.setup();
    const { patches } = useApi(
      month({ payments: [pay({ _id: 'p9', salaryAdvance: true, amount: 1000 }), pay()] })
    );
    setup();
    const table = await screen.findByRole('table', { name: 'Salary payments' });
    expect(within(table).getByText('Advance')).toBeInTheDocument();
    expect(within(table).getByText('₹1,000')).toHaveClass('mono');
    expect(within(table).getAllByText('Cash in hand').length).toBeGreaterThan(0);

    await user.click(within(table).getAllByRole('button', { name: 'More actions' })[0]);
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit salary payment' });
    const amount = within(dialog).getByLabelText(/^Amount/);
    await user.clear(amount);
    await user.type(amount, '1200');
    await user.click(within(dialog).getByRole('button', { name: 'Save salary' }));
    await waitFor(() => expect(patches).toHaveLength(1));
    expect(patches[0]).toMatchObject({ amount: 1200 });
  });

  it('deletes a payment after a confirm', async () => {
    const user = userEvent.setup();
    const { deletes } = useApi();
    setup();
    const table = await screen.findByRole('table', { name: 'Salary payments' });
    await user.click(within(table).getByRole('button', { name: 'More actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    const confirm = await screen.findByRole('dialog', { name: /Delete salary payment/ });
    await user.click(within(confirm).getByRole('button', { name: 'Delete payment' }));
    await waitFor(() => expect(deletes).toEqual(['p1']));
  });

  it('shows no pay buttons when the employee cannot be paid', async () => {
    useApi();
    setup(false);
    expect(await screen.findByText('Part paid')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Pay salary' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Salary advance' })).not.toBeInTheDocument();
  });

  it('shows what carries to next month after an overpayment', async () => {
    useApi(month({ earned: 10000, paid: 12000, due: 0, carriedOut: 2000, status: 'paid' }));
    setup();
    const row = (await screen.findByText('Carries to next month')).closest('div')!;
    expect(within(row).getByText('₹2,000')).toHaveClass('mono');
  });

  it('shows an error with a retry when the month fails to load', async () => {
    useApi();
    server.use(
      http.get(apiUrl(BASE), () =>
        HttpResponse.json({ success: false, error: { message: 'Boom' } }, { status: 500 })
      )
    );
    setup();
    expect(await screen.findByRole('button', { name: /Try again|Retry/ })).toBeInTheDocument();
  });
});
