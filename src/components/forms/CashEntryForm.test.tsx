import { beforeEach, describe, expect, it, vi } from 'vitest';
import { http } from 'msw';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';
import { renderWithProviders, signedIn } from '../../test/render';
import { CashEntryForm } from './CashEntryForm';
import type { Account, CashEntryInput, Payment, UpdateCashEntryInput } from '../../types';

const account = (over: Partial<Account>): Account => ({
  _id: 'cash1',
  name: 'Cash in hand',
  kind: 'cash',
  openingBalance: 0,
  openingDate: '2000-01-01',
  isActive: true,
  isDefault: true,
  balance: 0,
  ...over,
});
const ACCOUNTS = [account({}), account({ _id: 'bank1', name: 'Bank', kind: 'bank' })];

beforeEach(() => {
  localStorage.clear();
  server.use(
    http.get(apiUrl('/businesses'), () =>
      ok([{ _id: 'biz-1', name: 'Patel', settings: { incomeCategories: ['Rent in'] } }])
    ),
    http.get(apiUrl('/businesses/biz-1/accounts'), () => ok(ACCOUNTS))
  );
});

type Submitted = CashEntryInput | UpdateCashEntryInput;

function setup(props: Partial<Parameters<typeof CashEntryForm>[0]> = {}) {
  const onSubmit = vi.fn<(v: Submitted) => Promise<void>>().mockResolvedValue();
  renderWithProviders(
    <>
      <CashEntryForm formId="f" kind="expense" onSubmit={onSubmit} {...props} />
      <button type="submit" form="f">
        Save
      </button>
    </>,
    { preloadedState: signedIn() }
  );
  return { onSubmit, save: () => screen.getByRole('button', { name: 'Save' }) };
}

describe('CashEntryForm edit', () => {
  it('clears a payee, reference and notes the user emptied', async () => {
    const user = userEvent.setup();
    const initial = {
      _id: 'e1',
      kind: 'expense',
      type: 'payable',
      category: 'Fuel',
      payee: 'Indian Oil',
      reference: 'R1',
      notes: 'Tank',
      amount: 300,
      method: 'cash',
      accountId: 'cash1',
      date: '2026-12-10T00:00:00.000Z',
    } as Payment;
    const { onSubmit, save } = setup({ initial });
    await user.clear(screen.getByLabelText('Payee'));
    await user.clear(screen.getByLabelText('Reference'));
    await user.clear(screen.getByLabelText('Notes'));
    await user.click(save());
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ payee: '', reference: '', notes: '' });
  });
});

describe('CashEntryForm', () => {
  it('records an expense with a default category, payee and account', async () => {
    const user = userEvent.setup();
    const { onSubmit, save } = setup();
    await waitFor(() => expect(screen.getByLabelText('Account')).toHaveValue('cash1'));
    const category = screen.getByLabelText(/Category/);
    expect(
      within(category)
        .getAllByRole('option')
        .map(o => o.textContent)
    ).toContain('Fuel');
    await user.selectOptions(category, 'Fuel');
    await user.type(screen.getByLabelText(/Amount/), '300');
    await user.type(screen.getByLabelText('Payee'), 'Indian Oil');
    await user.click(save());
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      kind: 'expense',
      category: 'Fuel',
      amount: 300,
      method: 'cash',
      accountId: 'cash1',
      payee: 'Indian Oil',
    });
  });

  it('asks for a category', async () => {
    const user = userEvent.setup();
    const { onSubmit, save } = setup();
    await user.type(screen.getByLabelText(/Amount/), '300');
    await user.click(save());
    expect((await screen.findAllByText('Pick a category')).length).toBeGreaterThan(0);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('offers the business’s own income categories', async () => {
    setup({ kind: 'other_income' });
    await waitFor(() =>
      expect(
        within(screen.getByLabelText(/Category/))
          .getAllByRole('option')
          .map(o => o.textContent)
      ).toContain('Rent in')
    );
  });

  it('records owner money in either direction', async () => {
    const user = userEvent.setup();
    const { onSubmit, save } = setup({ kind: 'owner_money' });
    await user.click(screen.getByRole('radio', { name: 'Money out' }));
    await user.type(screen.getByLabelText(/Amount/), '5000');
    await waitFor(() => expect(screen.getByLabelText('Account')).toHaveValue('cash1'));
    await user.click(save());
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      kind: 'owner_money',
      direction: 'out',
      amount: 5000,
    });
  });

  it('moves money between two accounts and refuses one account twice', async () => {
    const user = userEvent.setup();
    const { onSubmit, save } = setup({ kind: 'transfer' });
    await waitFor(() => expect(screen.getByLabelText('From account')).toHaveValue('cash1'));
    expect(screen.getByLabelText('To account')).toHaveValue('bank1');
    await user.type(screen.getByLabelText(/Amount/), '1000');
    await user.selectOptions(screen.getByLabelText('To account'), 'cash1');
    await user.click(save());
    expect((await screen.findAllByText('Pick two different accounts')).length).toBeGreaterThan(0);
    expect(onSubmit).not.toHaveBeenCalled();

    await user.selectOptions(screen.getByLabelText('To account'), 'bank1');
    await user.click(save());
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual(
      expect.objectContaining({
        kind: 'transfer',
        accountId: 'cash1',
        toAccountId: 'bank1',
        amount: 1000,
      })
    );
  });

  it('edits an expense whose category left the list, keeping it', async () => {
    const user = userEvent.setup();
    const initial = {
      _id: 'e1',
      kind: 'expense',
      type: 'payable',
      category: 'Diesel',
      amount: 300,
      method: 'cash',
      accountId: 'cash1',
      date: '2026-12-10T00:00:00.000Z',
    } as Payment;
    const { onSubmit, save } = setup({ initial });
    expect(screen.getByLabelText(/Category/)).toHaveValue('Diesel');
    await user.clear(screen.getByLabelText(/Amount/));
    await user.type(screen.getByLabelText(/Amount/), '450');
    await user.click(save());
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    const sent = onSubmit.mock.calls[0][0];
    expect(sent).toMatchObject({ amount: 450, category: 'Diesel', date: '2026-12-10' });
    expect(sent).not.toHaveProperty('kind');
  });
});
