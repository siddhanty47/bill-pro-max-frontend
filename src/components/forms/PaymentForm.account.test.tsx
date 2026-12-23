import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { PaymentForm } from './PaymentForm';
import { PaymentEditForm } from '../../pages/payment/PaymentEditForm';
import { renderWithProviders, signedIn } from '../../test/render';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';
import type { Account, Party, Payment } from '../../types';

const acct = (over: Partial<Account>): Account => ({
  _id: 'x',
  name: 'x',
  kind: 'cash',
  openingBalance: 0,
  openingDate: '2000-01-01',
  isActive: true,
  isDefault: false,
  balance: 0,
  ...over,
});
const ACCOUNTS = [
  acct({ _id: 'cash1', name: 'Cash in hand', kind: 'cash', isDefault: true }),
  acct({ _id: 'bank1', name: 'Bank', kind: 'bank', isDefault: true }),
  acct({ _id: 'hdfc', name: 'HDFC current', kind: 'bank' }),
];
const OLD = acct({ _id: 'old', name: 'Old till', kind: 'cash', isActive: false });

let accountsQuery = '';
beforeEach(() => {
  localStorage.clear();
  accountsQuery = '';
  server.use(
    http.get(apiUrl('/businesses/biz-1/accounts'), ({ request }) => {
      accountsQuery = new URL(request.url).search;
      return ok(accountsQuery.includes('includeArchived') ? [...ACCOUNTS, OLD] : ACCOUNTS);
    }),
    http.post(apiUrl('/businesses/biz-1/payments/allocation-preview'), () =>
      ok({ rows: [], unapplied: 0 })
    ),
    http.get(apiUrl('/businesses/biz-1/payments/open-dues'), () => ok([]))
  );
});

const PARTIES = [
  {
    _id: 'p1',
    code: 'MEHT',
    name: 'Mehta Builders',
    roles: ['client'],
    contact: { person: 'R', phone: '9820041275' },
    sites: [],
  } as unknown as Party,
];

function setup() {
  const onSubmit = vi.fn().mockResolvedValue(undefined);
  const utils = renderWithProviders(
    <PaymentForm parties={PARTIES} bills={[]} onSubmit={onSubmit} defaultPartyId="p1" />,
    { preloadedState: signedIn() }
  );
  return { ...utils, onSubmit };
}

const accountSelect = () => screen.findByLabelText('Account');

describe('PaymentForm account', () => {
  it('defaults to the last used account', async () => {
    localStorage.setItem('bpm:lastAccount:biz-1', 'hdfc');
    setup();
    expect(await accountSelect()).toHaveValue('hdfc');
  });

  it('with no last account, cash picks the default cash account and UPI the default bank', async () => {
    const { user } = setup();
    const select = await accountSelect();
    await waitFor(() => expect(select).toHaveValue('bank1')); // bank transfer is the default method
    await user.selectOptions(screen.getByLabelText(/payment method/i), 'cash');
    expect(select).toHaveValue('cash1');
    await user.selectOptions(screen.getByLabelText(/payment method/i), 'upi');
    expect(select).toHaveValue('bank1');
  });

  it('a picked account stays when the method changes', async () => {
    const { user } = setup();
    const select = await accountSelect();
    await user.selectOptions(select, 'hdfc');
    await user.selectOptions(screen.getByLabelText(/payment method/i), 'cash');
    expect(select).toHaveValue('hdfc');
  });

  it('submitting sends accountId and remembers it', async () => {
    const { user, onSubmit } = setup();
    await user.selectOptions(await accountSelect(), 'hdfc');
    await user.type(screen.getByLabelText(/^amount/i), '500');
    await user.click(screen.getByRole('button', { name: /^record payment$/i }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ amount: 500, accountId: 'hdfc' });
    expect(localStorage.getItem('bpm:lastAccount:biz-1')).toBe('hdfc');
  });

  it('archived accounts are not offered on a new payment', async () => {
    setup();
    await accountSelect();
    expect(screen.queryByRole('option', { name: 'Old till' })).not.toBeInTheDocument();
  });

  it('users who cannot read accounts see no account field and send none', async () => {
    server.use(
      http.get(apiUrl('/businesses/biz-1/accounts'), () =>
        HttpResponse.json({ success: false, error: { message: 'no' } }, { status: 403 })
      )
    );
    const { user, onSubmit } = setup();
    await user.type(screen.getByLabelText(/^amount/i), '500');
    await user.click(screen.getByRole('button', { name: /^record payment$/i }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).not.toHaveProperty('accountId');
    expect(screen.queryByLabelText('Account')).not.toBeInTheDocument();
  });

  it('money recorded as an advance goes to the picked account too', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const onSubmitAdvance = vi.fn().mockResolvedValue(undefined);
    const { user } = renderWithProviders(
      <PaymentForm
        parties={PARTIES}
        bills={[]}
        onSubmit={onSubmit}
        onSubmitAdvance={onSubmitAdvance}
        defaultPartyId="p1"
      />,
      { preloadedState: signedIn() }
    );
    await user.click(screen.getByRole('radio', { name: 'Advance' }));
    await user.selectOptions(await accountSelect(), 'hdfc');
    await user.type(screen.getByLabelText(/^amount/i), '700');
    await user.click(screen.getByRole('button', { name: /^record payment$/i }));
    await waitFor(() => expect(onSubmitAdvance).toHaveBeenCalledTimes(1));
    expect(onSubmitAdvance.mock.calls[0][0].data).toMatchObject({
      purpose: 'advance',
      amount: 700,
      accountId: 'hdfc',
    });
    expect(localStorage.getItem('bpm:lastAccount:biz-1')).toBe('hdfc');
  });
});

describe('PaymentEditForm account', () => {
  const payment = {
    _id: 'pay1',
    businessId: 'biz-1',
    type: 'receivable',
    kind: 'receipt',
    partyId: 'p1',
    amount: 500,
    currency: 'INR',
    method: 'cash',
    date: '2026-05-01',
    status: 'completed',
    accountId: 'old',
    createdAt: '',
    updatedAt: '',
  } as Payment;

  it('keeps the archived account the payment already uses, and sends a new pick', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const { user } = renderWithProviders(
      <PaymentEditForm payment={payment} sites={[]} onSubmit={onSubmit} formId="f" />,
      { preloadedState: signedIn() }
    );
    const select = await accountSelect();
    expect(select).toHaveValue('old');
    expect(accountsQuery).toContain('includeArchived=true');
    expect(screen.getByRole('option', { name: 'Old till (archived)' })).toBeInTheDocument();
    await user.selectOptions(select, 'hdfc');
    expect(select).toHaveValue('hdfc');
  });

  it('a payment saved before accounts gets no account unless one is picked', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    localStorage.setItem('bpm:lastAccount:biz-1', 'hdfc');
    const { user } = renderWithProviders(
      <PaymentEditForm
        payment={{ ...payment, accountId: undefined }}
        sites={[]}
        onSubmit={onSubmit}
        formId="f"
      />,
      { preloadedState: signedIn() }
    );
    expect(await accountSelect()).toHaveValue('');
    await user.clear(screen.getByLabelText(/amount/i));
    await user.type(screen.getByLabelText(/amount/i), '600');
    const form = document.getElementById('f') as HTMLFormElement;
    form.requestSubmit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).not.toHaveProperty('accountId');
  });
});
