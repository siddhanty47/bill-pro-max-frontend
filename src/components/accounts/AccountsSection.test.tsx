import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { AccountsSection } from './AccountsSection';
import { pickChoice } from '../../test/pickChoice';
import { renderWithProviders, signedIn } from '../../test/render';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';
import type { RootState } from '../../store';
import type { Account } from '../../types';

const ACCOUNTS: Account[] = [
  {
    _id: 'cash1',
    name: 'Cash in hand',
    kind: 'cash',
    openingBalance: 0,
    openingDate: '2000-01-01T00:00:00.000Z',
    isActive: true,
    isDefault: true,
    balance: 1300,
  },
];

function setup(role: string) {
  let posted: unknown;
  server.use(
    http.get(apiUrl('/businesses'), () => ok([{ _id: 'biz-1', name: 'Patel Scaffold Co.' }])),
    http.get(apiUrl('/businesses/biz-1/members'), () =>
      ok([{ _id: 'm1', businessId: 'biz-1', userId: 'u1', email: 'a@x.in', role }])
    ),
    http.get(apiUrl('/businesses/biz-1/accounts'), () => ok(ACCOUNTS)),
    http.post(apiUrl('/businesses/biz-1/accounts'), async ({ request }) => {
      posted = await request.json();
      return ok({ ...ACCOUNTS[0], _id: 'a2', name: 'HDFC current', kind: 'bank' });
    }),
    http.post(apiUrl('/businesses/biz-1/accounts/cash1/archive'), () =>
      HttpResponse.json(
        {
          success: false,
          error: { code: 'VALIDATION_ERROR', message: 'Choose another default first' },
        },
        { status: 400 }
      )
    )
  );
  const base = signedIn('biz-1');
  const utils = renderWithProviders(<AccountsSection />, {
    preloadedState: {
      ...base,
      auth: { ...(base.auth as RootState['auth']), user: { id: 'u1' } as never },
    },
  });
  return { ...utils, posted: () => posted };
}

describe('AccountsSection', () => {
  it('lists accounts with their balance', async () => {
    setup('accountant');
    const table = await screen.findByRole('table', { name: 'Accounts' });
    expect(within(table).getByText('Cash in hand (default)')).toBeInTheDocument();
    expect(within(table).getByText('₹1,300')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'New account' })).not.toBeInTheDocument();
  });

  it('lets the owner create an account with an opening balance', async () => {
    const { user, posted } = setup('owner');
    await user.click(await screen.findByRole('button', { name: 'New account' }));
    const dialog = await screen.findByRole('dialog', { name: 'New account' });
    await user.type(within(dialog).getByLabelText(/^name/i), 'HDFC current');
    await pickChoice(user, 'Kind', 'Bank', within(dialog));
    await user.type(within(dialog).getByLabelText(/opening balance/i), '-2000');
    await user.clear(within(dialog).getByLabelText(/opening date/i));
    await user.type(within(dialog).getByLabelText(/opening date/i), '2026-04-01');
    await user.click(within(dialog).getByRole('button', { name: 'Save account' }));
    await waitFor(() =>
      expect(posted()).toEqual({
        name: 'HDFC current',
        kind: 'bank',
        openingBalance: -2000,
        openingDate: '2026-04-01',
      })
    );
  });

  it("shows the backend's reason when archiving a default account fails", async () => {
    const { user } = setup('owner');
    const table = await screen.findByRole('table', { name: 'Accounts' });
    await user.click(within(table).getByRole('button', { name: 'More actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Archive' }));
    expect(await screen.findByText('Choose another default first')).toBeInTheDocument();
  });
});
