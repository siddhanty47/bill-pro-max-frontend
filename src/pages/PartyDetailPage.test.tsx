import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { Route, Routes, useLocation } from 'react-router-dom';
import { PartyDetailPage } from './PartyDetailPage';
import { renderWithProviders, signedIn } from '../test/render';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';
import { makeBillNote } from '../test/factories';
import { todayIso } from '../reports/params';
import type { Bill, BillNote, Party, Payment } from '../types';
import { fixToday } from '../test/today';

fixToday('2026-12-31T10:00:00Z');

const BASE = '/businesses/biz-1/parties/p1';
const REPORTS = '/businesses/biz-1/reports';

const makeParty = (over: Partial<Party> = {}): Party =>
  ({
    _id: 'p1',
    businessId: 'biz-1',
    code: 'MEHT',
    name: 'Mehta Builders',
    roles: ['client', 'supplier'],
    contact: {
      person: 'Rakesh Mehta',
      phone: '9820041275',
      address: 'Plot 12, Andheri East',
      gst: '27AABCM1234F1Z5',
      stateCode: '27',
    },
    sites: [
      { code: 'PLOT', address: 'Plot 12, Andheri', stateCode: '27' },
      { code: 'SECT', address: 'Sector 5, Vashi' },
    ],
    agreements: [
      {
        agreementId: 'AG-001',
        siteCode: 'PLOT',
        startDate: '2025-09-01T00:00:00.000Z',
        status: 'active',
        terms: { billingCycle: 'monthly', paymentDueDays: 15 },
        rates: [],
        createdAt: '2025-09-01T00:00:00.000Z',
      },
      {
        agreementId: 'AG-002',
        siteCode: 'SECT',
        startDate: '2025-01-01T00:00:00.000Z',
        endDate: '2025-06-30T00:00:00.000Z',
        status: 'expired',
        terms: { billingCycle: 'monthly', paymentDueDays: 15 },
        rates: [],
        createdAt: '2025-01-01T00:00:00.000Z',
      },
    ],
    isActive: true,
    notes: 'Pays by cheque at month end',
    createdAt: '2025-09-01T00:00:00.000Z',
    updatedAt: '2025-11-16T00:00:00.000Z',
    ...over,
  }) as Party;

const bill = (over: Partial<Bill>): Bill =>
  ({
    _id: 'b1',
    businessId: 'biz-1',
    billNumber: 'B-0001',
    partyId: 'p1',
    agreementId: 'AG-001',
    billingPeriod: { start: '2025-09-01T00:00:00.000Z', end: '2025-09-30T00:00:00.000Z' },
    billDate: '2025-09-30T00:00:00.000Z',
    items: [],
    totalAmount: 184200,
    status: 'sent',
    ...over,
  }) as Bill;

const bills = [
  bill({}),
  bill({
    _id: 'b2',
    billNumber: 'B-0002',
    agreementId: 'AG-002',
    billDate: '2025-10-31T00:00:00.000Z',
    totalAmount: 99.5,
  }),
];

const payments = [
  {
    _id: 'pay1',
    businessId: 'biz-1',
    type: 'receivable',
    partyId: 'p1',
    billId: 'b1',
    amount: 50000,
    currency: 'INR',
    method: 'bank_transfer',
    reference: 'UTR123',
    date: '2025-10-05T00:00:00.000Z',
    status: 'completed',
    createdAt: '2025-10-05T00:00:00.000Z',
    updatedAt: '2025-10-05T00:00:00.000Z',
  },
] as Payment[];

const BY_SITE = {
  partyId: 'p1',
  sites: [
    {
      siteCode: null,
      address: 'Plot 12, Andheri East',
      isDefault: true,
      opening: 50,
      billed: 0,
      received: 20,
      outstanding: 30,
    },
    {
      siteCode: 'PLOT',
      address: 'Plot 12, Andheri',
      isDefault: false,
      opening: 1000,
      billed: 300,
      received: 100,
      outstanding: 1200,
    },
    {
      siteCode: 'SECT',
      address: 'Sector 5, Vashi',
      isDefault: false,
      opening: -200,
      billed: 400,
      received: 70,
      outstanding: 130,
    },
  ],
  total: { opening: 850, billed: 700, received: 190, outstanding: 1360 },
};

const paged = <T,>(data: T[]) =>
  HttpResponse.json({
    success: true,
    data,
    pagination: { page: 1, pageSize: 100, total: data.length, totalPages: 1 },
  });

function useApi(party: Party = makeParty(), notes: BillNote[] = []) {
  server.use(
    http.get(apiUrl('/businesses/biz-1/bill-notes'), () => paged(notes)),
    http.get(apiUrl('/businesses'), () => ok([])),
    http.get(apiUrl(BASE), () => ok(party)),
    http.get(apiUrl('/businesses/biz-1/inventory'), () => paged([])),
    http.get(apiUrl('/businesses/biz-1/bills'), () => paged(bills)),
    http.get(apiUrl('/businesses/biz-1/payments'), () => paged(payments)),
    http.get(apiUrl(`${BASE}/outstanding-by-site`), () => ok(BY_SITE)),
    http.get(apiUrl('/businesses/biz-1/parties/outstanding'), () =>
      ok({
        totalOutstanding: 45000,
        parties: [
          {
            partyId: party._id,
            partyName: party.name,
            partyCode: party.code,
            openingBalance: party.openingBalance ?? 0,
            totalBilled: 0,
            totalReceived: 0,
            outstanding: 45000,
          },
        ],
        currency: 'INR',
      })
    )
  );
}

/** Captures PATCH bodies sent to a path and replies with the party. */
function capturePatch(path: string) {
  const bodies: unknown[] = [];
  server.use(
    http.patch(apiUrl(path), async ({ request }) => {
      bodies.push(await request.json());
      return ok(makeParty());
    })
  );
  return bodies;
}

function Where() {
  const { pathname, search, state } = useLocation();
  return (
    <>
      <div data-testid="where">{pathname}</div>
      <div data-testid="search">{search}</div>
      <div data-testid="state">{JSON.stringify(state)}</div>
    </>
  );
}

function renderPage() {
  return renderWithProviders(
    <Routes>
      <Route path="/parties/:partyId" element={<PartyDetailPage />} />
      <Route path="*" element={<Where />} />
    </Routes>,
    { preloadedState: signedIn(), route: '/parties/p1' }
  );
}

async function openTab(user: ReturnType<typeof renderPage>['user'], name: RegExp) {
  await user.click(await screen.findByRole('tab', { name }));
}

afterEach(() => vi.restoreAllMocks());

describe('PartyDetailPage', () => {
  it('shows what we owe a supplier, its purchases, and adds one for it', async () => {
    useApi(makeParty({ roles: ['supplier'] }));
    const owed = { opening: 0, billed: 0, received: 0, paidOut: 40000, purchases: 100000 };
    const purchase = {
      _id: 'pu1',
      date: '2020-04-17T00:00:00.000Z',
      invoiceNumber: '001',
      items: [{ itemId: 'i1', itemName: 'Base jack' }],
      totalCost: 100000,
    };
    server.use(
      http.get(apiUrl('/businesses'), () => ok([{ _id: 'biz-1', name: 'Shiv' }])),
      http.get(apiUrl('/businesses/biz-1/parties'), () =>
        paged([makeParty({ roles: ['supplier'] })])
      ),
      http.get(apiUrl('/businesses/biz-1/members'), () =>
        ok([{ _id: 'm1', userId: 'u1', role: 'accountant' }])
      ),
      http.get(apiUrl(`${BASE}/outstanding-by-site`), () =>
        ok({
          partyId: 'p1',
          sites: [{ siteCode: null, address: '', isDefault: true, ...owed, outstanding: -60000 }],
          total: { ...owed, outstanding: -60000 },
        })
      ),
      http.get(apiUrl('/businesses/biz-1/parties/outstanding'), () =>
        ok({ totalOutstanding: -60000, parties: [{ partyId: 'p1', outstanding: -60000 }] })
      ),
      http.get(apiUrl('/businesses/biz-1/purchases'), ({ request }) => {
        expect(new URL(request.url).searchParams.get('supplierPartyId')).toBe('p1');
        return paged([purchase]);
      })
    );
    const state = signedIn();
    const { user } = renderWithProviders(
      <Routes>
        <Route path="/parties/:partyId" element={<PartyDetailPage />} />
        <Route path="*" element={<Where />} />
      </Routes>,
      {
        preloadedState: { auth: { ...state.auth!, user: { id: 'u1' } } } as typeof state,
        route: '/parties/p1',
      }
    );
    expect((await screen.findAllByText('We owe')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('₹60,000').length).toBeGreaterThan(0);
    const sites = screen.getByRole('table', { name: 'Outstanding by site' });
    expect(within(sites).getByRole('columnheader', { name: 'Purchases' })).toBeInTheDocument();
    expect(within(sites).getAllByText('₹1,00,000')).toHaveLength(2);

    await user.click(screen.getByRole('button', { name: /^More/ }));
    await user.click(await screen.findByRole('menuitem', { name: 'Add purchase' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Add purchase' }));
    expect(await dialog.findByRole('combobox', { name: /supplier/i })).toHaveValue(
      makeParty().name
    );
    await user.click(dialog.getByRole('button', { name: 'Cancel' }));

    await user.click(screen.getByRole('tab', { name: 'Purchases' }));
    const table = await screen.findByRole('table', { name: 'Purchases' });
    await user.click(await within(table).findByText('Base jack'));
    expect(screen.getByTestId('where')).toHaveTextContent('/purchases/pu1');
  });

  it('keeps an advance from a customer as a negative outstanding, with no purchases tab', async () => {
    useApi(makeParty({ roles: ['client'] }));
    server.use(
      http.get(apiUrl('/businesses/biz-1/parties/outstanding'), () =>
        ok({ totalOutstanding: -500, parties: [{ partyId: 'p1', outstanding: -500 }] })
      )
    );
    renderPage();
    expect((await screen.findAllByText('-₹500')).length).toBeGreaterThan(0);
    expect(screen.queryByText('We owe')).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Purchases' })).not.toBeInTheDocument();
  });

  it('shows a spinner while loading', () => {
    useApi();
    renderPage();
    expect(screen.getByText('Loading party…')).toBeInTheDocument();
  });

  it('shows the error with a retry', async () => {
    useApi();
    server.use(
      http.get(apiUrl(BASE), () =>
        HttpResponse.json(
          { success: false, error: { message: 'Party not found' } },
          { status: 404 }
        )
      )
    );
    renderPage();
    expect(await screen.findByText(/Party not found/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Try again|Retry/ })).toBeInTheDocument();
  });

  it('renders the header, summary, tabs with counts and the overview', async () => {
    useApi();
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Mehta Builders', level: 1 })).toBeVisible();
    expect(screen.getAllByText('Active')).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Back to Parties' })).toHaveAttribute(
      'href',
      '/parties'
    );

    const tabs = screen.getAllByRole('tab').map(t => t.textContent);
    expect(tabs).toEqual([
      'Overview',
      'Sites & agreements 2',
      expect.stringMatching(/^Bills & notes/),
      expect.stringMatching(/^Payments/),
      'Purchases',
      'Statements & share links',
      'History',
    ]);
    expect(await screen.findByRole('tab', { name: 'Payments 1' })).toBeInTheDocument();

    const strip = screen.getByLabelText('Mehta Builders summary');
    expect(await within(strip).findByText('₹45,000')).toBeInTheDocument();
    expect(within(strip).getByRole('link', { name: '9820041275' })).toHaveAttribute(
      'href',
      'tel:9820041275'
    );

    const contact = screen.getByRole('heading', { name: 'Contact' }).closest('section')!;
    expect(within(contact).getByText('Contact person')).toBeInTheDocument();
    expect(within(contact).getByText('9820041275')).toHaveClass('mono');
    expect(within(contact).queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByText('Pays by cheque at month end')).toBeInTheDocument();

    const info = screen.getByRole('heading', { name: 'Record info' }).closest('section')!;
    expect(within(info).getByText('Client, Supplier')).toBeInTheDocument();
    expect(within(info).getByText('1 Sep 2025')).toBeInTheDocument();
    expect(within(info).getByText('16 Nov 2025')).toBeInTheDocument();
  });

  it('header actions: Record payment, Edit, More', async () => {
    useApi();
    const { user } = renderPage();
    const header = await screen.findByRole('banner');
    await within(header).findByRole('button', { name: 'Record payment' });
    expect(
      within(header)
        .getAllByRole('button')
        .map(b => b.getAttribute('aria-label') ?? b.textContent)
    ).toEqual(['Record payment', 'Edit', 'More actions']);
    await user.click(screen.getByRole('button', { name: 'More actions' }));
    expect(screen.getAllByRole('menuitem').map(m => m.textContent)).toEqual([
      'Download statement',
      'Pay out',
      'Record deposit',
      'New site',
      'New agreement',
      'Share link',
    ]);
  });

  it('Edit opens the party form and saves it', async () => {
    useApi();
    const bodies = capturePatch(BASE);
    const { user } = renderPage();
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit party' });
    const name = within(dialog).getByLabelText(/Party name/);
    await user.clear(name);
    await user.type(name, 'Mehta Infra');
    await user.click(within(dialog).getByRole('button', { name: 'Save party' }));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toMatchObject({ name: 'Mehta Infra' });
    expect(bodies[0]).not.toHaveProperty('initialSite');
    expect(await screen.findByText('Party saved')).toBeInTheDocument();
  });

  it('Record payment opens the payment form with the party chosen', async () => {
    useApi();
    const bodies: unknown[] = [];
    server.use(
      http.post(apiUrl('/businesses/biz-1/payments'), async ({ request }) => {
        bodies.push(await request.json());
        return ok({ _id: 'pay-9' });
      })
    );
    const { user } = renderPage();
    await user.click(await screen.findByRole('button', { name: 'Record payment' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Record payment from Mehta Builders',
    });
    const amount = within(dialog).getByLabelText(/Amount/);
    expect(amount).toHaveAttribute('inputmode', 'decimal');
    await user.type(amount, '5000');
    await user.click(within(dialog).getByRole('button', { name: 'Record payment' }));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toMatchObject({ partyId: 'p1', amount: 5000, type: 'receivable' });
    expect(await screen.findByText('Payment recorded')).toBeInTheDocument();
  });

  it('Record payment can hold the money as an advance', async () => {
    useApi();
    let body: unknown;
    server.use(
      http.post(apiUrl('/businesses/biz-1/parties/p1/deposits'), async ({ request }) => {
        body = await request.json();
        return ok({ _id: 'd1' });
      })
    );
    const { user } = renderPage();
    await user.click(await screen.findByRole('button', { name: 'Record payment' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Record payment from Mehta Builders',
    });
    await user.type(within(dialog).getByLabelText(/Amount/), '3000');
    await user.click(within(dialog).getByRole('radio', { name: 'Advance' }));
    await user.click(within(dialog).getByRole('button', { name: 'Record payment' }));
    await waitFor(() => expect(body).toMatchObject({ purpose: 'advance', amount: 3000 }));
    expect(await screen.findByText('Advance recorded')).toBeInTheDocument();
  });

  it('Pay out (More) records money paid to the party', async () => {
    useApi();
    const bodies: unknown[] = [];
    server.use(
      http.post(apiUrl('/businesses/biz-1/payments'), async ({ request }) => {
        bodies.push(await request.json());
        return ok({ _id: 'pay-10' });
      })
    );
    const { user } = renderPage();
    await user.click(await screen.findByRole('button', { name: 'More actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Pay out' }));
    const dialog = await screen.findByRole('dialog', { name: 'Pay out to Mehta Builders' });
    expect(within(dialog).queryByLabelText(/link to bill/i)).not.toBeInTheDocument();
    await user.type(within(dialog).getByLabelText(/Amount/), '2500');
    await user.click(within(dialog).getByRole('button', { name: 'Record payout' }));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toMatchObject({ partyId: 'p1', amount: 2500, type: 'payable' });
    expect(await screen.findByText('Payout recorded')).toBeInTheDocument();
  });

  it('Record deposit (More) opens the deposit form, and held deposits show on the overview', async () => {
    useApi();
    const bodies: unknown[] = [];
    let held = false;
    server.use(
      http.get(apiUrl(`${BASE}/deposits`), () =>
        ok(
          held
            ? {
                entries: [],
                summary: {
                  sites: [
                    {
                      siteCode: null,
                      agreed: 0,
                      received: 900,
                      refunded: 0,
                      adjusted: 0,
                      held: 900,
                      short: 0,
                    },
                  ],
                  totalHeld: 900,
                },
              }
            : { entries: [], summary: { sites: [], totalHeld: 0 } }
        )
      ),
      http.post(apiUrl(`${BASE}/deposits`), async ({ request }) => {
        bodies.push(await request.json());
        held = true;
        return ok({ _id: 'd1' });
      })
    );
    const { user } = renderPage();
    await screen.findByRole('heading', { name: 'Contact' });
    expect(screen.queryByRole('table', { name: 'Deposits' })).not.toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'More actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Record deposit' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Record deposit from Mehta Builders',
    });
    await user.type(within(dialog).getByLabelText(/Amount/), '900');
    await user.click(within(dialog).getByRole('button', { name: 'Record deposit' }));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toMatchObject({ kind: 'received', amount: 900 });
    expect(await screen.findByRole('table', { name: 'Deposits' })).toBeInTheDocument();
  });

  it('shows the balance read only', async () => {
    useApi(makeParty({ openingBalance: 12500.5, openingBalanceDate: '2026-03-31T00:00:00.000Z' }));
    renderPage();
    const balance = (await screen.findByRole('heading', { name: 'Balance' })).closest('section')!;
    expect(await within(balance).findByText('₹45,000')).toBeInTheDocument();
    expect(within(balance).getByText('₹12,500.50')).toBeInTheDocument();
    expect(within(balance).getByText(/^31 Mar/)).toBeInTheDocument();
    expect(within(balance).queryByRole('button')).not.toBeInTheDocument();
  });

  it('shows "Not added" for a party without an opening balance', async () => {
    useApi();
    renderPage();
    const balance = (await screen.findByRole('heading', { name: 'Balance' })).closest('section')!;
    expect(within(balance).getAllByText('Not added').length).toBeGreaterThan(0);
  });

  it('lists sites and agreements and edits a site in a dialog', async () => {
    useApi();
    const bodies = capturePatch(`${BASE}/sites/:code`);
    const { user } = renderPage();
    await openTab(user, /Sites & agreements/);

    const sites = screen.getByRole('table', { name: 'Sites' });
    const plot = within(sites).getByRole('row', { name: /PLOT/ });
    expect(within(plot).getByText('PLOT')).toHaveClass('mono');

    await user.click(within(plot).getByRole('button', { name: 'More actions' }));
    await user.click(screen.getByRole('menuitem', { name: /Edit site/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit site PLOT' });
    const address = within(dialog).getByLabelText(/Site address/);
    await user.clear(address);
    await user.type(address, '  Plot 14  ');
    await user.clear(within(dialog).getByLabelText('State code'));
    await user.click(within(dialog).getByRole('button', { name: 'Save site' }));
    await waitFor(() => expect(bodies).toEqual([{ address: 'Plot 14' }]));

    const agreements = screen.getByRole('table', { name: 'Agreements' });
    const ag1 = within(agreements).getByRole('row', { name: /AG-001/ });
    expect(within(ag1).getByRole('link', { name: 'AG-001' })).toHaveAttribute(
      'href',
      '/agreements/AG-001'
    );
    expect(within(ag1).getByText('Active')).toBeInTheDocument();
    const ag2 = within(agreements).getByRole('row', { name: /AG-002/ });
    expect(within(ag2).getByText('30 Jun 2025')).toBeInTheDocument();
    await user.click(within(ag2).getByText('SECT'));
    expect(screen.getByTestId('where')).toHaveTextContent('/agreements/AG-002');
  });

  it('refuses a site without an address or with a bad state code', async () => {
    useApi();
    const bodies = capturePatch(`${BASE}/sites/:code`);
    const { user } = renderPage();
    await openTab(user, /Sites & agreements/);
    const plot = within(screen.getByRole('table', { name: 'Sites' })).getByRole('row', {
      name: /PLOT/,
    });
    await user.click(within(plot).getByRole('button', { name: 'More actions' }));
    await user.click(screen.getByRole('menuitem', { name: /Edit site/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit site PLOT' });
    await user.clear(within(dialog).getByLabelText(/Site address/));
    await user.click(within(dialog).getByRole('button', { name: 'Save site' }));
    expect(await within(dialog).findByText('Enter the site address')).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText(/Site address/), 'Plot 9');
    const state = within(dialog).getByLabelText('State code');
    await user.clear(state);
    await user.type(state, '7');
    await user.click(within(dialog).getByRole('button', { name: 'Save site' }));
    expect(await within(dialog).findByText(/State code is 2 digits/)).toBeInTheDocument();
    expect(bodies).toEqual([]);
  });

  it('opens new site and new agreement from More', async () => {
    useApi();
    const { user } = renderPage();
    await user.click(await screen.findByRole('button', { name: 'More actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'New site' }));
    expect(screen.getByRole('dialog', { name: 'Add site to Mehta Builders' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'More actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'New agreement' }));
    expect(
      screen.getByRole('dialog', { name: 'Add agreement for Mehta Builders' })
    ).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows empty states for a party with no sites or agreements', async () => {
    useApi(makeParty({ sites: [], agreements: [] }));
    const { user } = renderPage();
    await openTab(user, /Sites & agreements/);
    expect(screen.getAllByText('No sites yet').length).toBeGreaterThan(0);
    expect(screen.getAllByText('No agreements yet').length).toBeGreaterThan(0);
  });

  it('lists bills newest first, filters by site and opens a bill', async () => {
    useApi();
    const { user } = renderPage();
    await openTab(user, /Bills/);

    const table = await screen.findByRole('table', { name: 'Bills' });
    const numbers = () =>
      within(table)
        .queryAllByRole('link')
        .map(l => l.textContent);
    await waitFor(() => expect(numbers()).toEqual(['B-0002', 'B-0001']));
    const b1 = within(table).getByRole('row', { name: /B-0001/ });
    expect(within(b1).getByText('₹1,84,200')).toBeInTheDocument();
    expect(within(b1).getByText('30 Sep 2025')).not.toHaveClass('mono');
    expect(within(b1).getByText('1 Sep 2025 – 30 Sep 2025')).not.toHaveClass('mono');
    expect(within(b1).getByText('₹1,84,200')).toHaveClass('mono');
    expect(within(b1).getByText('AG-001 / PLOT')).toBeInTheDocument();
    expect(
      within(within(table).getByRole('row', { name: /B-0002/ })).getByText('₹99.50')
    ).toBeInTheDocument();

    await user.selectOptions(screen.getByRole('combobox', { name: 'Site' }), 'PLOT');
    expect(numbers()).toEqual(['B-0001']);

    await user.click(within(table).getByText('₹1,84,200'));
    expect(screen.getByTestId('where')).toHaveTextContent('/bills/b1');
  });

  it('shows a bill at its effective amount (total + issued notes)', async () => {
    useApi();
    server.use(
      http.get(apiUrl('/businesses/biz-1/bills'), () =>
        paged([bill({ totalAmount: 184200, notesTotal: -4200 })])
      )
    );
    const { user } = renderPage();
    await openTab(user, /Bills/);
    const table = await screen.findByRole('table', { name: 'Bills' });
    expect(await within(table).findByText('₹1,80,000')).toBeInTheDocument();
    expect(within(table).queryByText('₹1,84,200')).not.toBeInTheDocument();
  });

  it("lists the party's notes, asks only for this party's and opens a note", async () => {
    let search = '';
    const issued = makeBillNote({
      _id: 'n1',
      noteNumber: 'CN/2026-27/0001',
      status: 'issued',
      noteDate: '2026-11-21T00:00:00.000Z',
      billId: 'b1',
      billNumber: 'B-0001',
    });
    const draft = makeBillNote({
      _id: 'n2',
      type: 'debit',
      source: 'auto',
      totalAmount: 500,
      billId: 'b2',
      billNumber: 'B-0002',
    });
    useApi(makeParty(), [issued, draft]);
    server.use(
      http.get(apiUrl('/businesses/biz-1/bill-notes'), ({ request }) => {
        search = new URL(request.url).search;
        return paged([issued, draft]);
      })
    );
    const { user } = renderPage();
    await openTab(user, /Bills & notes/);

    expect(search).toContain('partyId=p1');
    const table = await screen.findByRole('table', { name: 'Party notes' });
    const headers = within(table)
      .getAllByRole('columnheader')
      .map(h => h.textContent);
    expect(headers).toEqual(['Number', 'Type', 'Bill', 'Date', 'Amount', 'Status', 'Source']);
    const row1 = within(table).getByRole('row', { name: /CN\/2026-27\/0001/ });
    expect(within(row1).getByText('Credit')).toBeInTheDocument();
    expect(within(row1).getByRole('link', { name: 'B-0001' })).toHaveAttribute('href', '/bills/b1');
    expect(within(row1).getByText('21 Nov')).toBeInTheDocument();
    expect(within(row1).getByText('-₹1,180')).toHaveClass('mono');
    expect(within(row1).getByText('Issued')).toBeInTheDocument();
    expect(within(row1).getByText('Manual')).toBeInTheDocument();
    const row2 = within(table).getByRole('row', { name: /Draft/ });
    expect(within(row2).getByText('+₹500')).toBeInTheDocument();
    expect(within(row2).getByText('Auto')).toBeInTheDocument();

    // Bulk selection is only on the Notes page.
    expect(within(table).queryByRole('checkbox')).not.toBeInTheDocument();

    const list = screen.getByRole('list', { name: 'Party notes' });
    expect(within(list).queryByRole('checkbox')).not.toBeInTheDocument();
    expect(within(list).getAllByRole('listitem')[0]).toHaveTextContent(
      '-₹1,180Credit note on B-0001Issued21 Nov · Manual'
    );

    await user.click(within(row2).getByText('Auto'));
    expect(screen.getByTestId('where')).toHaveTextContent('/bill-notes/n2');
  });

  it('shows an empty state when the party has no notes', async () => {
    useApi();
    const { user } = renderPage();
    await openTab(user, /Bills & notes/);
    expect(await screen.findAllByText('No notes yet')).not.toHaveLength(0);
  });

  it('opens a bill with the party bills as the prev/next context', async () => {
    useApi();
    const { user } = renderPage();
    await openTab(user, /Bills/);
    const table = await screen.findByRole('table', { name: 'Bills' });
    await waitFor(() => expect(within(table).getAllByRole('link')).toHaveLength(2));
    await user.click(within(table).getByRole('row', { name: /B-0001/ }));
    const { recordNav } = JSON.parse(screen.getByTestId('state').textContent ?? '');
    expect(recordNav.paths).toEqual(['/bills/b2', '/bills/b1']);
    expect(recordNav.paths[recordNav.index]).toBe('/bills/b1');
  });

  it('opens a payment with the party payments as record context', async () => {
    useApi();
    const { user } = renderPage();
    await openTab(user, /Payments/);
    const table = await screen.findByRole('table', { name: 'Payments' });
    await user.click(await within(table).findByText('UTR123'));
    expect(JSON.parse(screen.getByTestId('state').textContent ?? '').recordNav.paths).toContain(
      '/transactions/pay1'
    );
  });

  it('lists payments and links to the bill and the payment', async () => {
    useApi();
    const { user } = renderPage();
    await openTab(user, /Payments/);

    const table = await screen.findByRole('table', { name: 'Payments' });
    const row = await within(table).findByRole('row', { name: /UTR123/ });
    expect(within(row).getByText('₹50,000')).toBeInTheDocument();
    expect(within(row).getByText('Bank transfer')).toBeInTheDocument();
    expect(within(row).getByText('Completed')).toBeInTheDocument();
    expect(within(row).getByText('5 Oct 2025')).toBeInTheDocument();
    expect(within(row).getByText('PLOT')).toBeInTheDocument();
    expect(within(row).getByRole('link', { name: 'View bill' })).toHaveAttribute(
      'href',
      '/bills/b1'
    );
    await user.click(within(row).getByText('UTR123'));
    expect(screen.getByTestId('where')).toHaveTextContent('/transactions/pay1');
  });

  it('links a split payment to the bill it paid, or counts the bills', async () => {
    useApi();
    server.use(
      http.get(apiUrl('/businesses/biz-1/payments'), () =>
        paged([
          {
            ...payments[0],
            _id: 'payA',
            billId: undefined,
            reference: 'ONE',
            allocations: [{ billId: 'b2', amount: 99.5, source: 'auto' }],
          },
          {
            ...payments[0],
            _id: 'payB',
            billId: undefined,
            reference: 'TWO',
            allocations: [
              { billId: 'b1', amount: 1000, source: 'auto' },
              { billId: 'b2', amount: 99.5, source: 'auto' },
            ],
          },
        ] as Payment[])
      )
    );
    const { user } = renderPage();
    await openTab(user, /Payments/);
    const table = await screen.findByRole('table', { name: 'Payments' });
    const one = await within(table).findByRole('row', { name: /ONE/ });
    expect(within(one).getByRole('link', { name: 'View bill' })).toHaveAttribute(
      'href',
      '/bills/b2'
    );
    const two = within(table).getByRole('row', { name: /TWO/ });
    expect(within(two).getByText('2 bills')).toBeInTheDocument();
  });

  it('opens the bill from a payment row with no record context', async () => {
    useApi();
    const { user } = renderPage();
    await openTab(user, /Payments/);
    const table = await screen.findByRole('table', { name: 'Payments' });
    const row = await within(table).findByRole('row', { name: /UTR123/ });
    await user.click(within(row).getByRole('link', { name: 'View bill' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/bills/b1');
    expect(screen.getByTestId('state')).toHaveTextContent(/^(null)?$/);
  });

  it('opens a rent check from the day after the last bill', async () => {
    useApi();
    server.use(
      http.get(apiUrl(`${REPORTS}/catalog`), () =>
        ok([{ type: 'rent-check', title: 'Rent check' }])
      )
    );
    const { user } = renderPage();
    await screen.findByRole('heading', { name: 'Contact' });
    // The bills load on their own; the range follows them
    await screen.findByRole('tab', { name: /Bills.*2/ });
    await user.click(await screen.findByRole('button', { name: 'More actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Rent check' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/reports/rent-check');
    const search = new URLSearchParams(screen.getByTestId('search').textContent ?? '');
    expect(search.get('partyId')).toBe('p1');
    // AG-001 is the only active site; its last bill ended on 30 Sep 2025
    expect(search.get('from')).toBe('2025-10-01');
    expect(search.get('to')).toBe(todayIso());
    expect(search.get('run')).toBe('1');
  });

  it('offers the rent check only once the bills are known', async () => {
    useApi();
    server.use(
      http.get(apiUrl('/businesses/biz-1/bills'), () => HttpResponse.json({}, { status: 500 })),
      http.get(apiUrl(`${REPORTS}/catalog`), () =>
        ok([
          { type: 'rent-check', title: 'Rent check' },
          { type: 'sales-register', title: 'Sales register' },
        ])
      )
    );
    const { user } = renderPage();
    await screen.findByRole('heading', { name: 'Contact' });
    await user.click(await screen.findByRole('button', { name: 'More actions' }));
    expect(await screen.findByRole('menuitem', { name: 'Sales register' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Rent check' })).not.toBeInTheDocument();
  });

  it('previews and downloads a statement with the chosen parameters', async () => {
    useApi();
    const urls: string[] = [];
    server.use(
      http.get(apiUrl(`${REPORTS}/:type/data`), ({ request }) => {
        urls.push(request.url);
        return ok({
          type: 'bills',
          business: { name: 'Patel Scaffold' },
          party: { name: 'Mehta Builders', code: 'MEHT' },
          period: { from: '2025-09-01', to: '2025-09-30' },
          bills: [],
          totals: {},
          currency: 'INR',
        });
      }),
      http.get(apiUrl(`${REPORTS}/:type/pdf`), ({ request }) => {
        urls.push(request.url);
        return new HttpResponse('%PDF', {
          headers: { 'Content-Type': 'application/pdf' },
        });
      })
    );
    const createObjectURL = vi.fn(() => 'blob:statement');
    const revokeObjectURL = vi.fn();
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    const { user, unmount } = renderPage();
    await openTab(user, /Statements/);

    let preview = screen.getByRole('button', { name: 'Preview' });
    let download = screen.getByRole('button', { name: 'Download PDF' });
    expect(preview).toBeDisabled();
    expect(download).toBeDisabled();
    expect(preview).toHaveAccessibleDescription('Pick: From date, To date');
    expect(download).toHaveAccessibleDescription('Pick: From date, To date');
    expect(screen.getByLabelText(/^From/)).not.toHaveClass('mono');
    expect(screen.queryByRole('combobox', { name: /^Party/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Bills' }));
    await user.type(screen.getByLabelText(/^From/), '2025-09-01');
    await user.type(screen.getByLabelText(/^To/), '2025-09-30');
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Site or agreement' }),
      'agreement:AG-001'
    );
    // Switching the type remounts the runner: take the current buttons
    preview = screen.getByRole('button', { name: 'Preview' });
    download = screen.getByRole('button', { name: 'Download PDF' });
    expect(screen.queryByText(/^Pick:/)).not.toBeInTheDocument();
    expect(preview).not.toHaveAccessibleDescription();

    await user.click(preview);
    expect(await screen.findByText('No bills found for this period.')).toBeInTheDocument();

    await user.click(download);
    await waitFor(() => expect(click).toHaveBeenCalled());
    expect(createObjectURL).toHaveBeenCalled();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:statement');

    expect(urls.map(u => new URL(u).pathname)).toEqual([
      new URL(apiUrl(`${REPORTS}/party-bills/data`)).pathname,
      new URL(apiUrl(`${REPORTS}/party-bills/pdf`)).pathname,
    ]);
    for (const u of urls) {
      expect(Object.fromEntries(new URL(u).searchParams)).toEqual({
        partyId: 'p1',
        from: '2025-09-01',
        to: '2025-09-30',
        agreementId: 'AG-001',
      });
    }
    unmount();
  });

  it('shows the error when a statement fails', async () => {
    useApi(makeParty({ agreements: [] }));
    server.use(
      http.get(apiUrl(`${REPORTS}/:type/data`), () =>
        HttpResponse.json({ success: false, error: { message: 'Bad range' } }, { status: 400 })
      ),
      http.get(apiUrl(`${REPORTS}/:type/pdf`), () =>
        HttpResponse.json({ success: false, error: { message: 'Bad range' } }, { status: 400 })
      )
    );
    const { user, unmount } = renderPage();
    await openTab(user, /Statements/);
    expect(screen.queryByRole('combobox', { name: 'Agreement' })).not.toBeInTheDocument();
    await user.type(screen.getByLabelText(/^From/), '2025-09-01');
    await user.type(screen.getByLabelText(/^To/), '2025-09-30');
    await user.click(screen.getByRole('button', { name: 'Preview' }));
    expect(await screen.findByText('Bad range')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Download PDF' }));
    await waitFor(() => expect(screen.getAllByText('Bad range')).toHaveLength(2));
    unmount();
  });

  it('shows share links with statements, and the history tab', async () => {
    useApi();
    let historyUrl = '';
    server.use(
      http.get(apiUrl(`${BASE}/share-links`), () => ok([])),
      http.get(apiUrl('/businesses/biz-1/audit-logs/party/p1'), ({ request }) => {
        historyUrl = request.url;
        return paged([]);
      })
    );
    const { user } = renderPage();
    await openTab(user, /Statements & share links/);
    expect(screen.getByRole('heading', { name: 'New share link' })).toBeInTheDocument();
    expect(await screen.findAllByText('No share links yet')).not.toHaveLength(0);

    await openTab(user, /^History/);
    await waitFor(() => expect(historyUrl).toContain('/audit-logs/party/p1'));
  });

  it('shows what the party owes per site, default site first, with the total', async () => {
    useApi();
    renderPage();

    const table = await screen.findByRole('table', { name: 'Outstanding by site' });
    const rows = within(table).getAllByRole('row');
    expect(rows[1]).toHaveTextContent('Default site (party address)');
    expect(rows[1]).toHaveTextContent('₹30');
    expect(within(table).getByRole('row', { name: /PLOT/ })).toHaveTextContent('₹1,200');
    expect(within(table).getByRole('row', { name: /^Total/ })).toHaveTextContent('₹1,360');
  });

  it('shows money moved between sites only when some moved', async () => {
    useApi();
    renderPage();
    const plain = await screen.findByRole('table', { name: 'Outstanding by site' });
    expect(
      within(plain).queryByRole('columnheader', { name: 'Moved between sites' })
    ).not.toBeInTheDocument();
  });

  it('lists money moved between sites as its own column', async () => {
    useApi();
    server.use(
      http.get(apiUrl(`${BASE}/outstanding-by-site`), () =>
        ok({
          ...BY_SITE,
          sites: [
            { ...BY_SITE.sites[0], transferred: -100, outstanding: 130 },
            { ...BY_SITE.sites[1], transferred: 100, outstanding: 1100 },
            { ...BY_SITE.sites[2], transferred: 0 },
          ],
          total: { ...BY_SITE.total, transferred: 0 },
        })
      )
    );
    renderPage();
    const table = await screen.findByRole('table', { name: 'Outstanding by site' });
    await waitFor(() =>
      expect(
        within(table).getByRole('columnheader', { name: 'Moved between sites' })
      ).toBeInTheDocument()
    );
    expect(within(table).getByRole('row', { name: /PLOT/ })).toHaveTextContent('₹100');
    expect(within(table).getAllByRole('row')[1]).toHaveTextContent('-₹100');
  });

  it('scopes a statement to one site, and to the default site', async () => {
    useApi();
    const urls: string[] = [];
    server.use(
      http.get(apiUrl(`${REPORTS}/:type/data`), ({ request }) => {
        urls.push(request.url);
        return ok({
          type: 'bills',
          business: { name: 'Patel Scaffold' },
          party: { name: 'Mehta Builders', code: 'MEHT' },
          period: { from: '2025-09-01', to: '2025-09-30' },
          bills: [],
          totals: {},
          currency: 'INR',
        });
      })
    );
    const { user } = renderPage();
    await openTab(user, /Statements/);
    await user.click(screen.getByRole('radio', { name: 'Bills' }));
    await user.type(screen.getByLabelText(/^From/), '2025-09-01');
    await user.type(screen.getByLabelText(/^To/), '2025-09-30');
    const scope = screen.getByRole('combobox', { name: 'Site or agreement' });
    await within(scope).findByRole('option', { name: 'SECT' });

    await user.selectOptions(scope, 'site:SECT');
    await user.click(screen.getByRole('button', { name: 'Preview' }));
    await waitFor(() => expect(urls).toHaveLength(1));
    await user.selectOptions(scope, 'site:@default');
    await user.click(screen.getByRole('button', { name: 'Preview' }));
    await waitFor(() => expect(urls).toHaveLength(2));

    expect(new URL(urls[0]).searchParams.get('siteCode')).toBe('SECT');
    expect(new URL(urls[1]).searchParams.get('siteCode')).toBe('@default');
    expect(new URL(urls[1]).searchParams.get('agreementId')).toBeNull();
  });

  it('regenerates a statement from the party report history', async () => {
    useApi();
    const urls: string[] = [];
    server.use(
      http.get(apiUrl(`${REPORTS}/runs`), ({ request }) => {
        urls.push(request.url);
        return HttpResponse.json({
          success: true,
          data: [
            {
              _id: 'r1',
              type: 'party-aging',
              params: { partyId: 'p1', from: '2025-09-01', to: '2025-09-30' },
              title: 'Mehta Builders · 01 Sep 2025 – 30 Sep 2025',
              lastRunAt: '2026-12-04T10:00:00.000Z',
              lastRunBy: { userId: 'u1', name: 'Asha' },
              lastFormat: 'pdf',
              runCount: 2,
            },
          ],
          pagination: {
            page: 1,
            pageSize: 20,
            total: 1,
            totalPages: 1,
            hasNext: false,
            hasPrev: false,
          },
          message: 'ok',
          timestamp: '',
        });
      }),
      http.get(apiUrl(`${REPORTS}/party-aging/data`), () =>
        ok({
          type: 'aging',
          business: { name: 'Patel Scaffold' },
          party: { name: 'Mehta Builders', code: 'MEHT' },
          asOfDate: '2025-09-30',
          bills: [],
          buckets: { current: 0, days31_60: 0, days61_90: 0, days90Plus: 0 },
          grandTotal: 0,
          currency: 'INR',
        })
      )
    );
    const { user } = renderPage();
    await openTab(user, /Statements/);
    const history = await screen.findByRole('table', { name: 'Statement history' });
    expect(new URL(urls[0]).searchParams.get('partyId')).toBe('p1');
    await user.click(within(history).getByRole('button', { name: 'Generate again' }));
    expect(screen.getByRole('radio', { name: 'Aging' })).toBeChecked();
    expect(screen.getByLabelText(/^From/)).toHaveValue('01/09/2025');
    expect(await screen.findByText(/No outstanding/i)).toBeInTheDocument();
  });

  it('clears the preview when the statement type changes', async () => {
    useApi();
    server.use(
      http.get(apiUrl(`${REPORTS}/party-bills/data`), () =>
        ok({
          type: 'bills',
          business: { name: 'Patel Scaffold' },
          party: { name: 'Mehta Builders', code: 'MEHT' },
          period: { from: '2025-09-01', to: '2025-09-30' },
          bills: [],
          totals: {},
          currency: 'INR',
        })
      )
    );
    const { user } = renderPage();
    await openTab(user, /Statements/);
    await user.click(screen.getByRole('radio', { name: 'Bills' }));
    await user.type(screen.getByLabelText(/^From/), '2025-09-01');
    await user.type(screen.getByLabelText(/^To/), '2025-09-30');
    await user.click(screen.getByRole('button', { name: 'Preview' }));
    expect(await screen.findByText('No bills found for this period.')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Ledger' }));
    expect(screen.queryByText('No bills found for this period.')).not.toBeInTheDocument();
    expect(screen.getByLabelText(/^From/)).toHaveValue('01/09/2025');
  });

  it('shows how much of the old balance payments have paid', async () => {
    useApi(makeParty({ openingBalance: 3000 }));
    server.use(
      http.get(apiUrl('/businesses/biz-1/payments/open-dues'), () =>
        ok([
          {
            kind: 'opening',
            openingSite: null,
            siteCode: null,
            dueDate: '2025-04-01',
            amount: 3000,
            left: 1000,
          },
        ])
      )
    );
    renderPage();
    expect(await screen.findByText('₹2,000 paid')).toBeInTheDocument();
  });
});
