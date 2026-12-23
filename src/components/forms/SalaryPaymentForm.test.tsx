import { beforeEach, describe, expect, it, vi } from 'vitest';
import { http } from 'msw';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';
import { renderWithProviders, signedIn } from '../../test/render';
import { SalaryPaymentForm, type SalaryPaymentValues } from './SalaryPaymentForm';
import type { Account, Payment } from '../../types';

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

beforeEach(() => {
  localStorage.clear();
  server.use(
    http.get(apiUrl('/businesses'), () => ok([{ _id: 'biz-1', name: 'Patel' }])),
    http.get(apiUrl('/businesses/biz-1/accounts'), () =>
      ok([account({}), account({ _id: 'bank1', name: 'Bank', kind: 'bank' })])
    )
  );
});

function setup(props: Partial<Parameters<typeof SalaryPaymentForm>[0]> = {}) {
  const onSubmit = vi.fn<(v: SalaryPaymentValues) => Promise<void>>().mockResolvedValue();
  renderWithProviders(
    <>
      <SalaryPaymentForm formId="f" onSubmit={onSubmit} {...props} />
      <button type="submit" form="f">
        Save
      </button>
    </>,
    { preloadedState: signedIn() }
  );
  return { onSubmit, save: () => screen.getByRole('button', { name: 'Save' }) };
}

describe('SalaryPaymentForm', () => {
  it('starts at the amount due and sends it with the default cash account', async () => {
    const user = userEvent.setup();
    const { onSubmit, save } = setup({ defaultAmount: 8800 });
    expect(screen.getByLabelText(/^Amount/)).toHaveValue(8800);
    await waitFor(() => expect(screen.getByLabelText('Account')).toHaveValue('cash1'));
    await user.click(save());
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      amount: 8800,
      method: 'cash',
      accountId: 'cash1',
    });
    expect(onSubmit.mock.calls[0][0].reference).toBeUndefined();
  });

  it('starts empty for an advance and asks for an amount', async () => {
    const user = userEvent.setup();
    const { onSubmit, save } = setup();
    expect(screen.getByLabelText(/^Amount/)).toHaveValue(null);
    await user.click(save());
    expect(await screen.findAllByText('Enter an amount')).not.toHaveLength(0);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('edits a payment and clears notes the user emptied', async () => {
    const user = userEvent.setup();
    const initial = {
      _id: 'p1',
      kind: 'salary',
      amount: 5000,
      method: 'upi',
      accountId: 'bank1',
      notes: 'Half',
      date: '2026-11-30T00:00:00.000Z',
    } as Payment;
    const { onSubmit, save } = setup({ initial });
    expect(screen.getByLabelText(/^Amount/)).toHaveValue(5000);
    expect(screen.getByLabelText(/^Date/)).toHaveValue('2026-11-30');
    await user.clear(screen.getByLabelText('Notes'));
    await user.click(save());
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      amount: 5000,
      method: 'upi',
      accountId: 'bank1',
      date: '2026-11-30',
      notes: '',
      reference: '',
    });
  });
});
