/** What each role sees on the shared list pages: no button for something the server refuses. */
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { AgreementsPage } from '../pages/AgreementsPage';
import { BillsPage } from '../pages/BillsPage';
import { ChallansPage } from '../pages/ChallansPage';
import { InventoryPage } from '../pages/InventoryPage';
import { PartiesPage } from '../pages/PartiesPage';
import { PaymentsPage } from '../pages/PaymentsPage';
import { actAs } from '../test/role';
import { renderWithProviders, signedIn } from '../test/render';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';

const CHANGES = /^(new|add|generate|bulk|record|import|confirm|delete|send|mark|refresh)\b/i;

const party = {
  _id: 'p1',
  code: 'ACM',
  name: 'Acme',
  roles: ['client'],
  isActive: true,
  contact: { person: 'Ravi', phone: '98' },
  sites: [{ code: 'S1', address: 'Pune' }],
  agreements: [],
  createdAt: '2026-11-01',
  updatedAt: '2026-11-01',
};
const item = {
  _id: 'i1',
  code: 'PRP',
  name: 'Prop',
  category: 'Props',
  unit: 'pcs',
  totalQuantity: 10,
  availableQuantity: 10,
  rentedQuantity: 0,
  defaultRatePerDay: 7,
  isActive: true,
  createdAt: '2026-11-01',
  updatedAt: '2026-11-01',
};
const challan = {
  _id: 'c1',
  challanNumber: 'DC-1',
  type: 'delivery',
  partyId: 'p1',
  agreementId: 'AG-1',
  date: '2026-11-01',
  items: [],
  status: 'draft',
};

const requested: string[] = [];
beforeEach(() => {
  requested.length = 0;
  const page = (rows: object[]) =>
    HttpResponse.json({
      success: true,
      data: rows,
      pagination: { total: rows.length, page: 1, pageSize: 100, totalPages: 1 },
    });
  const at = (path: string, rows: object[]) =>
    http.get(apiUrl(`/businesses/biz-1${path}`), ({ request }) => {
      requested.push(new URL(request.url).pathname);
      return page(rows);
    });
  server.use(
    http.get(apiUrl('/businesses'), () => ok([{ _id: 'biz-1', name: 'Yard' }])),
    http.get(apiUrl('/businesses/biz-1/parties/outstanding'), ({ request }) => {
      requested.push(new URL(request.url).pathname);
      return ok({ totalOutstanding: 0, parties: [] });
    }),
    at('/parties', [party]),
    at('/inventory', [item]),
    at('/challans', [challan]),
    at('/bills', []),
    at('/payments', []),
    at('/accounts', []),
    at('/agreements', []),
    at('/quotations', [])
  );
});

const show = (page: ReactElement, route: string) =>
  renderWithProviders(page, { preloadedState: signedIn(), route });
const changeButtons = () =>
  screen
    .queryAllByRole('button')
    .concat(screen.queryAllByRole('link'))
    .map(b => b.getAttribute('aria-label') ?? b.textContent ?? '')
    .filter(name => CHANGES.test(name.trim()));

const PAGES: [string, ReactElement, string][] = [
  ['Challans', <ChallansPage />, '/challans?new=delivery'],
  ['Inventory', <InventoryPage />, '/inventory?new=item'],
  ['Parties', <PartiesPage />, '/parties?new=party'],
  ['Bills', <BillsPage />, '/bills?new=bill'],
  ['Transactions', <PaymentsPage />, '/transactions?new=payment'],
  ['Agreements', <AgreementsPage />, '/agreements?tab=quotations'],
];

describe('the CA (viewer)', () => {
  it.each(PAGES)('%s: nothing to change, and ?new= opens no form', async (name, page, route) => {
    actAs('viewer');
    show(page, route);
    await screen.findByRole('heading', { name });
    await waitFor(() => expect(screen.queryByText(/^Loading/)).not.toBeInTheDocument());
    expect(changeButtons()).toEqual([]);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('the owner, for comparison', () => {
  it.each(PAGES)('%s has buttons', async (name, page, route) => {
    show(page, route.split('?new')[0]);
    await screen.findByRole('heading', { name });
    await waitFor(() => expect(changeButtons()).not.toEqual([]));
  });
});

describe('the yard (staff)', () => {
  it('makes and confirms challans', async () => {
    actAs('staff');
    show(<ChallansPage />, '/challans');
    expect(await screen.findAllByRole('button', { name: 'Confirm' })).not.toHaveLength(0);
    expect(changeButtons().some(n => /new delivery/i.test(n))).toBe(true);
  });

  it('sees items without rates and cannot change them', async () => {
    actAs('staff');
    show(<InventoryPage />, '/inventory');
    expect(await screen.findAllByText('Prop')).not.toHaveLength(0);
    expect(screen.queryByText('Daily rate')).not.toBeInTheDocument();
    expect(changeButtons()).toEqual([]);
  });

  it('sees parties without dues, and never asks for them', async () => {
    actAs('staff');
    show(<PartiesPage />, '/parties');
    expect(await screen.findAllByText('Acme')).not.toHaveLength(0);
    expect(screen.queryByText('Outstanding')).not.toBeInTheDocument();
    expect(screen.queryByText(/₹/)).not.toBeInTheDocument();
    expect(requested.some(p => p.endsWith('/parties/outstanding'))).toBe(false);
    expect(changeButtons()).toEqual([]);
  });
});
