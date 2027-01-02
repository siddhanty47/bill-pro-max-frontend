import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { Route, Routes } from 'react-router-dom';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';
import { renderWithProviders, signedIn } from '../../test/render';
import type { CreateAgreementInput, UpdateSetupInput } from '../../types';
import { SiteStockPage } from './SiteStockPage';

const item = (n: number, more: object = {}) => ({
  _id: `i${n}`,
  code: `C${n}`,
  name: `Item ${n}`,
  category: 'Props',
  totalQuantity: 100,
  unit: 'pcs',
  defaultRatePerDay: 0.5,
  damageRate: 40,
  costPrice: 900,
  isActive: true,
  ...more,
});
const party = (id: string, name: string, more: object = {}) => ({
  _id: id,
  name,
  code: id,
  roles: ['client'],
  contact: {},
  sites: [{ code: 'S1', address: `${name} site` }],
  agreements: [],
  isActive: true,
  ...more,
});
const withStock = (pieces: number) => ({
  agreements: [
    {
      agreementId: 'A-1',
      siteCode: 'S1',
      status: 'active',
      rates: [{ itemId: 'i1', ratePerDay: 1, openingBalance: pieces }],
    },
  ],
});

function open({
  parties = [
    party('p1', 'Anil', withStock(450)),
    party('p2', 'Ravi'),
    party('p3', 'Mill', { roles: ['supplier'] }),
    party('p4', 'Old', { isActive: false }),
  ] as object[],
  items = [item(1), item(2, { defaultRatePerDay: undefined })] as object[],
  role = 'owner',
  answer = () => ok(party('p2', 'Ravi')) as Response,
} = {}) {
  const created: { partyId: string; body: CreateAgreementInput }[] = [];
  const updates: UpdateSetupInput[] = [];
  const base = '/businesses/biz-1';
  const page = (rows: object[]) =>
    HttpResponse.json({
      success: true,
      data: rows,
      pagination: { total: rows.length, page: 1, pageSize: 100, totalPages: 1 },
    });
  const setup = { steps: [{ id: 'siteStock', done: false }], hidden: false };
  server.use(
    http.get(apiUrl('/businesses'), () =>
      ok([
        {
          _id: 'biz-1',
          name: 'Yard',
          settings: { billingCycle: 'weekly', defaultPaymentDueDays: 7 },
        },
      ])
    ),
    http.get(apiUrl(`${base}/members/me`), () => ok({ role, employeeId: null })),
    http.get(apiUrl(`${base}/parties`), () => page(parties)),
    http.get(apiUrl(`${base}/inventory`), () => page(items)),
    http.get(apiUrl(`${base}/setup`), () => ok(setup)),
    http.patch(apiUrl(`${base}/setup`), async ({ request }) => {
      updates.push((await request.json()) as UpdateSetupInput);
      return ok(setup);
    }),
    http.post(apiUrl(`${base}/parties/:partyId/agreements`), async ({ request, params }) => {
      created.push({
        partyId: params.partyId as string,
        body: (await request.json()) as CreateAgreementInput,
      });
      return answer();
    })
  );
  const utils = renderWithProviders(
    <Routes>
      <Route path="/site-stock" element={<SiteStockPage />} />
      <Route path="/" element={<p>Home</p>} />
    </Routes>,
    { preloadedState: signedIn(), route: '/site-stock' }
  );
  return { ...utils, created, updates };
}

describe('SiteStockPage', () => {
  it('lists the sites of customers, those to fill first, and links to agreements', async () => {
    open();
    const list = await screen.findByRole('list', { name: 'Sites' });
    const rows = within(list).getAllByRole('listitem');
    expect(rows.map(r => r.textContent)).toEqual([
      expect.stringContaining('Ravi'),
      expect.stringContaining('Anil'),
    ]);
    expect(within(rows[1]).getByRole('link', { name: '450 pieces' })).toHaveAttribute(
      'href',
      '/agreements/A-1'
    );
  });

  it('saves only items with pieces, with the business terms and usual rates', async () => {
    const { user, created } = open();
    await user.click(await screen.findByRole('button', { name: 'Add pieces' }));
    const dialog = await screen.findByRole('dialog', { name: 'Ravi' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Pieces, Item 1' }), '120');
    expect(within(dialog).getByText(/You own 100\. Correct the count/)).toBeInTheDocument();
    expect(within(dialog).getByText(/billed weekly, due in 7 days/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Save 120 pieces' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(created).toHaveLength(1);
    expect(created[0].partyId).toBe('p2');
    expect(created[0].body).toMatchObject({
      siteCode: 'S1',
      terms: { billingCycle: 'weekly', paymentDueDays: 7 },
    });
    expect(created[0].body.startDate).toMatch(/^\d{4}-\d\d-\d\d$/);
    expect(created[0].body.rates).toEqual([
      { itemId: 'i1', ratePerDay: 0.5, openingBalance: 120, damageRate: 40, shortRate: 900 },
    ]);
  });

  it('asks for pieces, whole numbers and a rate before saving', async () => {
    const { user, created } = open();
    await user.click(await screen.findByRole('button', { name: 'Add pieces' }));
    await user.click(await screen.findByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Enter the pieces of at least one item.')).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: 'Pieces, Item 1' }), '1.5');
    await user.type(screen.getByRole('textbox', { name: 'Pieces, Item 2' }), '5');
    await user.click(screen.getByRole('button', { name: 'Save 5 pieces' }));
    expect(await screen.findByText('Check the lines marked in red.')).toBeInTheDocument();
    expect(screen.getByText('Enter a whole number')).toBeInTheDocument();
    expect(screen.getByText('Enter the rate for a day')).toBeInTheDocument();
    expect(created).toHaveLength(0);
  });

  it('keeps what was typed when saving fails', async () => {
    const { user } = open({
      answer: () =>
        HttpResponse.json(
          { success: false, message: "Site 'S1' already has an active agreement" },
          { status: 409 }
        ),
    });
    await user.click(await screen.findByRole('button', { name: 'Add pieces' }));
    await user.type(await screen.findByRole('textbox', { name: 'Pieces, Item 1' }), '1');
    await user.click(screen.getByRole('button', { name: 'Save 1 piece' }));
    expect(await screen.findByText(/already has an active agreement/)).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Pieces, Item 1' })).toHaveValue('1');
  });

  it('searches long lists of sites and items', async () => {
    const { user } = open({
      parties: Array.from({ length: 9 }, (_, i) => party(`p${i}`, `Party ${i}`)),
      items: Array.from({ length: 9 }, (_, i) => item(i)),
    });
    await user.type(await screen.findByRole('searchbox', { name: 'Search sites' }), 'party 7');
    expect(screen.getAllByRole('button', { name: 'Add pieces' })).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Add pieces' }));
    await user.type(await screen.findByRole('searchbox', { name: 'Search items' }), 'zzz{Enter}');
    expect(screen.getByText('No item found')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await user.clear(screen.getByRole('searchbox', { name: 'Search items' }));
    await user.type(screen.getByRole('searchbox', { name: 'Search items' }), 'item 3');
    expect(screen.getByRole('textbox', { name: 'Pieces, Item 3' })).toBeInTheDocument();
  });

  it('"That is all" ticks the step and goes Home', async () => {
    const { user, updates } = open();
    await user.click(await screen.findByRole('button', { name: 'That is all' }));
    expect(await screen.findByText('Home')).toBeInTheDocument();
    expect(updates).toEqual([{ siteStockDone: true }]);
  });

  it('staff can look but not change', async () => {
    open({ role: 'staff' });
    expect(await screen.findByText('Ravi')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add pieces' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'That is all' })).not.toBeInTheDocument();
  });

  it('says what is needed first', async () => {
    const { unmount } = open({ items: [] });
    expect(await screen.findByText('Add your items first')).toBeInTheDocument();
    unmount();
    open({ parties: [] });
    expect(await screen.findByText('No sites yet')).toBeInTheDocument();
  });
});
