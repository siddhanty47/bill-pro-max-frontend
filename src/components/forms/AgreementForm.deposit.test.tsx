import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { http } from 'msw';
import { AgreementForm } from './AgreementForm';
import { renderWithProviders, signedIn } from '../../test/render';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';
import type { Account, Inventory, Site } from '../../types';

const items = [
  {
    _id: 'i1',
    code: 'LAD',
    name: 'Ladder',
    category: 'Access',
    unit: 'pcs',
    defaultRatePerDay: 2,
  } as Inventory,
];
const sites: Site[] = [{ code: 'S1', address: 'Plot 12' }];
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

beforeEach(() => {
  localStorage.clear();
  server.use(
    http.get(apiUrl('/businesses'), () => ok([])),
    http.get(apiUrl('/businesses/biz-1/accounts'), () =>
      ok([
        acct({ _id: 'cash1', name: 'Cash in hand', kind: 'cash', isDefault: true }),
        acct({ _id: 'bank1', name: 'Bank', kind: 'bank', isDefault: true }),
      ])
    )
  );
});

function setup() {
  const onSubmit = vi.fn().mockResolvedValue(undefined);
  const utils = renderWithProviders(
    <AgreementForm
      inventoryItems={items}
      sites={sites}
      existingAgreements={[]}
      onSubmit={onSubmit}
      onCancel={vi.fn()}
    />,
    { preloadedState: signedIn() }
  );
  return { ...utils, onSubmit };
}

async function fillBasics(user: ReturnType<typeof setup>['user']) {
  await user.selectOptions(screen.getByLabelText(/^site/i), 'S1');
  fireEvent.change(screen.getByLabelText(/start date/i), { target: { value: '2026-05-01' } });
  const dep = screen.getByLabelText(/security deposit/i);
  await user.clear(dep);
  await user.type(dep, '10000');
  await user.click(screen.getByRole('checkbox', { name: /access/i }));
}

const submit = () => screen.getByRole('button', { name: /^create agreement$/i });

describe('AgreementForm received now', () => {
  it('ticked: sends depositReceived prefilled from the deposit and start date', async () => {
    const { user, onSubmit } = setup();
    await fillBasics(user);
    await user.click(screen.getByRole('checkbox', { name: 'Received now' }));
    const amount = screen.getByLabelText(/amount received/i);
    expect(amount).toHaveValue(10000);
    await user.clear(amount);
    await user.type(amount, '5000');
    expect(await screen.findByLabelText('Account')).toHaveValue('cash1');
    await user.click(submit());
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].depositReceived).toEqual({
      amount: 5000,
      date: '2026-05-01',
      method: 'cash',
      accountId: 'cash1',
    });
  });

  it('unticked: no depositReceived and no received fields', async () => {
    const { user, onSubmit } = setup();
    await fillBasics(user);
    expect(screen.queryByLabelText(/amount received/i)).not.toBeInTheDocument();
    await user.click(submit());
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).not.toHaveProperty('depositReceived');
  });

  it('ticked with amount 0 shows an error and does not submit', async () => {
    const { user, onSubmit } = setup();
    await fillBasics(user);
    await user.click(screen.getByRole('checkbox', { name: 'Received now' }));
    await user.clear(screen.getByLabelText(/amount received/i));
    await user.type(screen.getByLabelText(/amount received/i), '0');
    await user.click(submit());
    expect(await screen.findByText('Amount must be positive')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });
  it('a cleared amount does not block saving once "Received now" is unticked', async () => {
    const { user, onSubmit } = setup();
    await fillBasics(user);
    await user.click(screen.getByRole('checkbox', { name: 'Received now' }));
    await user.clear(screen.getByLabelText(/amount received/i));
    await user.click(screen.getByRole('checkbox', { name: 'Received now' }));
    await user.click(submit());
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).not.toHaveProperty('depositReceived');
  });

  it('ticked with an empty amount says the amount must be positive', async () => {
    const { user, onSubmit } = setup();
    await fillBasics(user);
    await user.click(screen.getByRole('checkbox', { name: 'Received now' }));
    await user.clear(screen.getByLabelText(/amount received/i));
    await user.click(submit());
    expect(await screen.findByText('Amount must be positive')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
