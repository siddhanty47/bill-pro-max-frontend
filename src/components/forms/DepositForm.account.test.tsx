import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { DepositForm, type DepositFormValues } from './DepositForm';
import { renderWithProviders, signedIn } from '../../test/render';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';
import type { Account } from '../../types';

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
const sites = [{ code: 'A', label: 'A' }];

beforeEach(() => {
  localStorage.clear();
  server.use(
    http.get(apiUrl('/businesses'), () => ok([])),
    http.get(apiUrl('/businesses/biz-1/accounts'), () => ok(ACCOUNTS))
  );
});

function setup(props: Partial<Parameters<typeof DepositForm>[0]> = {}) {
  const onSubmit = vi.fn<(v: DepositFormValues) => Promise<void>>().mockResolvedValue();
  renderWithProviders(
    <>
      <DepositForm formId="f" mode="received" sites={sites} onSubmit={onSubmit} {...props} />
      <button type="submit" form="f">
        Save
      </button>
    </>,
    { preloadedState: signedIn() }
  );
  return { onSubmit, save: () => screen.getByRole('button', { name: 'Save' }) };
}

describe('DepositForm account', () => {
  it('a received deposit starts on the default cash account and sends it', async () => {
    const user = userEvent.setup();
    const { onSubmit, save } = setup();
    expect(await screen.findByLabelText('Account')).toHaveValue('cash1');
    await user.type(screen.getByLabelText(/Amount/), '2500');
    await user.click(save());
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ amount: 2500, accountId: 'cash1' });
    expect(localStorage.getItem('bpm:lastAccount:biz-1')).toBe('cash1');
  });

  it('follows the method to the bank account until one is picked', async () => {
    const user = userEvent.setup();
    setup();
    await screen.findByLabelText('Account');
    await user.selectOptions(screen.getByLabelText(/Method/), 'upi');
    expect(screen.getByLabelText('Account')).toHaveValue('bank1');
    await user.selectOptions(screen.getByLabelText('Account'), 'hdfc');
    await user.selectOptions(screen.getByLabelText(/Method/), 'cash');
    expect(screen.getByLabelText('Account')).toHaveValue('hdfc');
  });

  it('an adjustment has no account field', async () => {
    setup({ mode: 'adjusted', held: 1000, initialSite: 'A' });
    await screen.findByLabelText(/Amount/);
    await waitFor(() => expect(screen.queryByLabelText('Account')).not.toBeInTheDocument());
  });

  it('editing a received entry starts on its account', async () => {
    setup({
      mode: 'edit',
      kind: 'received',
      initial: {
        siteCode: 'A',
        amount: 100,
        date: '2026-05-01',
        method: 'cash',
        accountId: 'hdfc',
      },
    });
    expect(await screen.findByLabelText('Account')).toHaveValue('hdfc');
  });

  it('no account field and no accountId when accounts cannot be read', async () => {
    server.use(
      http.get(apiUrl('/businesses/biz-1/accounts'), () =>
        HttpResponse.json({ success: false }, { status: 403 })
      )
    );
    const user = userEvent.setup();
    const { onSubmit, save } = setup();
    await user.type(screen.getByLabelText(/Amount/), '10');
    await user.click(save());
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(screen.queryByLabelText('Account')).not.toBeInTheDocument();
    expect(onSubmit.mock.calls[0][0].accountId).toBeUndefined();
  });
});
