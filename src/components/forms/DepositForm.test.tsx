import { beforeEach, describe, expect, it, vi } from 'vitest';
import { http } from 'msw';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { renderWithProviders, signedIn } from '../../test/render';
import userEvent from '@testing-library/user-event';
import { DepositForm, type DepositFormValues } from './DepositForm';

const sites = [
  { code: '', label: 'Default site (party address)' },
  { code: 'A', label: 'A' },
];

beforeEach(() => {
  server.use(
    http.get(apiUrl('/businesses'), () => ok([])),
    http.get(apiUrl('/businesses/biz-1/accounts'), () => ok([]))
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

describe('DepositForm', () => {
  it('records a received deposit with site, amount, method and date', async () => {
    const user = userEvent.setup();
    const { onSubmit, save } = setup();
    await user.selectOptions(screen.getByLabelText('Site'), 'A');
    await user.type(screen.getByLabelText(/Amount/), '2500');
    await user.selectOptions(screen.getByLabelText(/Method/), 'upi');
    await user.type(screen.getByLabelText('Reference'), 'UTR9');
    await user.click(save());
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      siteCode: 'A',
      amount: 2500,
      method: 'upi',
      reference: 'UTR9',
    });
  });

  it('refund over held shows an error and does not submit', async () => {
    const user = userEvent.setup();
    const { onSubmit, save } = setup({ mode: 'refunded', held: 1000, initialSite: 'A' });
    await user.type(screen.getByLabelText(/Amount/), '1000.5');
    await user.click(save());
    expect(await screen.findByText('Only ₹1,000 held for this site')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('refund all fills the held amount', async () => {
    const user = userEvent.setup();
    setup({ mode: 'refunded', held: 1234.5, initialSite: 'A' });
    expect(screen.getByText(/Held/)).toHaveTextContent('₹1,234.50');
    await user.click(screen.getByRole('button', { name: 'Refund all' }));
    expect(screen.getByLabelText(/Amount/)).toHaveValue(1234.5);
  });

  it('adjust shows dues, warns when it leaves credit, and needs no method', async () => {
    const user = userEvent.setup();
    const { onSubmit, save } = setup({
      mode: 'adjusted',
      held: 5000,
      dues: 1000,
      initialSite: 'A',
    });
    expect(screen.queryByLabelText(/Method/)).not.toBeInTheDocument();
    expect(screen.getByText('Lowers what the party owes on this site.')).toBeInTheDocument();
    expect(screen.getByText(/Dues/)).toHaveTextContent('₹1,000');
    await user.type(screen.getByLabelText(/Amount/), '3000');
    expect(screen.getByText('This leaves the party in credit.')).toBeInTheDocument();
    await user.click(save());
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ siteCode: 'A', amount: 3000 });
  });

  it('a double tap on save submits once', async () => {
    let resolve: () => void = () => {};
    const { onSubmit, save } = setup();
    onSubmit.mockImplementation(() => new Promise<void>(r => (resolve = r)));
    fireEvent.change(screen.getByLabelText(/Amount/), { target: { value: '100' } });
    fireEvent.click(save());
    fireEvent.click(save());
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    // Still pending: another tap is ignored
    fireEvent.click(save());
    await new Promise(r => setTimeout(r, 20));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    resolve();
  });

  it('edit locks the site and allows up to held plus the original amount', async () => {
    const user = userEvent.setup();
    const { onSubmit, save } = setup({
      mode: 'edit',
      kind: 'refunded',
      held: 200,
      initial: { siteCode: 'A', amount: 300, date: '2026-05-10', method: 'cash' },
    });
    expect(screen.getByLabelText('Site')).toBeDisabled();
    const amount = screen.getByLabelText(/Amount/);
    await user.clear(amount);
    await user.type(amount, '501');
    await user.click(save());
    expect(await screen.findByText('Only ₹500 held for this site')).toBeInTheDocument();
    await user.clear(amount);
    await user.type(amount, '500');
    await user.click(save());
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  });

  it('reports dirty state', async () => {
    const user = userEvent.setup();
    const onDirtyChange = vi.fn();
    setup({ onDirtyChange });
    await user.type(screen.getByLabelText(/Amount/), '5');
    expect(onDirtyChange).toHaveBeenLastCalledWith(true);
  });

  it('defaults the date to today in India, even just after midnight', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    // 00:30 IST on 18 Dec = 19:00 UTC on 17 Dec
    vi.setSystemTime(new Date('2026-12-17T19:00:00.000Z'));
    try {
      setup();
      expect(screen.getByLabelText(/Date/)).toHaveValue('18/12/2026');
    } finally {
      vi.useRealTimers();
    }
  });
});
