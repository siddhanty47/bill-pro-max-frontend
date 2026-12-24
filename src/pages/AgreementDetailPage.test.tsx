import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { Route, Routes, useLocation } from 'react-router-dom';
import { AgreementDetailPage } from './AgreementDetailPage';
import { renderWithProviders, signedIn } from '../test/render';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';
import type {
  AgreementRateWithItem,
  AgreementWithParty,
  Challan,
  ItemWithParty,
  SiteClosure,
} from '../types';

const role = vi.hoisted(() => ({ canManage: true }));
vi.mock('../hooks/useCanManageEmployees', () => ({
  useCanManageEmployees: () => role.canManage,
}));

const BASE = '/businesses/biz-1/agreements/AG-001';

const makeAgreement = (over: Partial<AgreementWithParty> = {}): AgreementWithParty => ({
  agreementId: 'AG-001',
  siteCode: 'S1',
  partyId: 'p1',
  partyName: 'Mehta Builders',
  startDate: '2025-04-01T00:00:00.000Z',
  endDate: undefined,
  status: 'active',
  terms: {
    billingCycle: 'monthly',
    paymentDueDays: 30,
    securityDeposit: 50000,
    deliveryCartage: 1500,
    returnCartage: undefined,
  },
  rates: [{ itemId: 'i1', ratePerDay: 5, openingBalance: 0 }],
  createdAt: '2025-03-20T10:00:00.000Z',
  ...over,
});

const rates: AgreementRateWithItem[] = [
  {
    itemId: 'i1',
    itemCode: 'LAD',
    itemName: 'Ladder 1.5m',
    itemCategory: 'Ladders',
    ratePerDay: 5,
    openingBalance: 10,
  },
  {
    itemId: 'i2',
    itemCode: 'PRP',
    itemName: 'Prop 3m',
    itemCategory: 'Props',
    ratePerDay: 1250.5,
    openingBalance: 0,
  },
];

const itemsAtSite: ItemWithParty[] = [{ itemId: 'i1', itemName: 'Ladder 1.5m', quantity: 24 }];

const challans = [
  {
    _id: 'c1',
    agreementId: 'AG-001',
    challanNumber: 'D-2026-27-0001',
    type: 'delivery',
    date: '2025-11-10T00:00:00.000Z',
    items: [{}, {}],
    status: 'confirmed',
  },
  {
    _id: 'c2',
    agreementId: 'AG-001',
    challanNumber: 'R-2026-27-0002',
    type: 'return',
    date: '2025-11-12T00:00:00.000Z',
    items: [{}],
    status: 'draft',
  },
] as unknown as Challan[];

const paged = <T,>(data: T[]) =>
  HttpResponse.json({
    success: true,
    data,
    pagination: { page: 1, pageSize: 100, total: data.length, totalPages: 1 },
  });

/** Inventory: only the prop has its own damage/short rates */
const inventory = [
  { _id: 'i2', code: 'PRP', name: 'Prop 3m', damageRate: 300, costPrice: 900, isActive: true },
];

function useApi(
  opts: {
    agreement?: AgreementWithParty;
    rates?: AgreementRateWithItem[];
    closure?: SiteClosure | null;
  } = {}
) {
  server.use(
    http.get(apiUrl('/businesses/biz-1/site-closures/by-agreement/AG-001'), () =>
      ok(opts.closure ?? null)
    ),
    http.get(apiUrl('/businesses'), () => ok([])),
    http.get(apiUrl('/businesses/biz-1/inventory'), () => paged(inventory)),
    http.get(apiUrl(BASE), () => ok(opts.agreement ?? makeAgreement())),
    http.get(apiUrl(`${BASE}/rates`), () => ok(opts.rates ?? rates)),
    http.get(apiUrl('/businesses/biz-1/challans/items-with-party/p1'), () => ok(itemsAtSite)),
    http.get(apiUrl('/businesses/biz-1/challans'), () => paged(challans)),
    http.get(apiUrl('/businesses/biz-1/agreements'), () => ok([opts.agreement ?? makeAgreement()])),
    http.get(apiUrl('/businesses/biz-1/parties/p1/deposits'), () =>
      ok({ entries: [], summary: { sites: [], totalHeld: 0, advanceHeld: 0 } })
    )
  );
}

/** Captures bodies PATCHed to `path`. */
function capturePatch(path: string) {
  const bodies: unknown[] = [];
  server.use(
    http.patch(apiUrl(path), async ({ request }) => {
      bodies.push(await request.json());
      return ok(makeAgreement());
    })
  );
  return bodies;
}

function Where() {
  const { pathname, state } = useLocation();
  return (
    <>
      <div>challan page</div>
      <div data-testid="where">{pathname}</div>
      <div data-testid="state">{JSON.stringify(state)}</div>
    </>
  );
}

function renderPage() {
  return renderWithProviders(
    <Routes>
      <Route path="/agreements/:agreementId" element={<AgreementDetailPage />} />
      <Route path="*" element={<Where />} />
    </Routes>,
    { preloadedState: signedIn(), route: '/agreements/AG-001' }
  );
}

async function openTab(user: ReturnType<typeof renderPage>['user'], name: RegExp) {
  await user.click(await screen.findByRole('tab', { name }));
}

describe('AgreementDetailPage', () => {
  it('shows the error with a retry', async () => {
    useApi();
    server.use(
      http.get(apiUrl(BASE), () =>
        HttpResponse.json(
          { success: false, error: { message: 'Agreement not found' } },
          { status: 404 }
        )
      )
    );
    renderPage();
    expect(await screen.findByText(/Agreement not found/)).toBeInTheDocument();
  });

  it('renders the header, summary, tabs with counts, period, terms and record info', async () => {
    useApi();
    renderPage();
    expect(await screen.findByRole('heading', { name: 'AG-001', level: 1 })).toBeVisible();
    expect(screen.getAllByText('Active')).not.toHaveLength(0);
    expect(screen.getByRole('link', { name: 'Back to Agreements' })).toHaveAttribute(
      'href',
      '/agreements'
    );
    await waitFor(() =>
      expect(screen.getAllByRole('tab').map(t => t.textContent)).toEqual([
        'Overview',
        'Site items 1',
        'Challans 2',
        'History',
      ])
    );
    const strip = screen.getByLabelText('AG-001 summary');
    expect(within(strip).getByText('From 1 Apr 2025')).toBeVisible();
    expect(await within(strip).findByText('24')).toHaveClass('mono');

    const period = screen.getByRole('heading', { name: 'Period' }).closest('section')!;
    expect(within(period).getByText('1 Apr 2025')).toBeVisible();
    expect(within(period).getByText('Not added')).toBeVisible();

    const terms = screen.getByRole('heading', { name: 'Terms' }).closest('section')!;
    expect(within(terms).getByText('Monthly')).toBeVisible();
    expect(within(terms).getByText('30')).toHaveClass('mono');
    expect(within(terms).getAllByText('Not added')).toHaveLength(3);
    expect(within(terms).queryByRole('button')).not.toBeInTheDocument();

    const info = screen.getByRole('heading', { name: 'Record info' }).closest('section')!;
    expect(within(info).getByText('AG-001')).toHaveClass('mono');
    expect(within(info).getByRole('link', { name: 'Mehta Builders' })).toHaveAttribute(
      'href',
      '/parties/p1'
    );
    expect(within(info).getByText('20 Mar 2025')).toBeInTheDocument();
  });

  it('shows the party with the site address in the summary and record info', async () => {
    useApi({ agreement: makeAgreement({ siteAddress: 'Plot 4, Sector 62, Noida' }) });
    renderPage();
    const strip = await screen.findByLabelText('AG-001 summary');
    expect(within(strip).getByRole('link', { name: /Mehta Builders/ })).toHaveAttribute(
      'href',
      '/parties/p1'
    );
    expect(within(strip).getByText('Plot 4, Sector 62, Noida')).toBeVisible();
    const info = screen.getByRole('heading', { name: 'Record info' }).closest('section')!;
    expect(within(info).getByText('Plot 4, Sector 62, Noida')).toBeVisible();
  });

  it('shows no tab counts while the lists are loading', async () => {
    useApi();
    server.use(
      http.get(apiUrl('/businesses/biz-1/challans'), async () => {
        await new Promise(r => setTimeout(r, 300));
        return paged(challans);
      })
    );
    renderPage();
    expect(await screen.findByRole('tab', { name: 'Challans' })).toBeInTheDocument();
    expect(await screen.findByRole('tab', { name: 'Challans 2' })).toBeInTheDocument();
  });

  it('lists rates read only with mono right-aligned values', async () => {
    useApi();
    renderPage();
    const table = await screen.findByRole('table', { name: 'Items and rates' });
    const row = await within(table).findByRole('row', { name: /Ladder 1.5m/ });
    expect(within(row).getByText('LAD')).toHaveClass('mono');
    expect(within(row).getByText('₹5').closest('td')).toHaveClass('mono', 'right');
    expect(within(row).queryByRole('button')).not.toBeInTheDocument();
  });

  it("shows damage and short rates; lines saved without them show the item's own rates", async () => {
    useApi({
      rates: [{ ...rates[0], damageRate: 400, shortRate: 1450 }, { ...rates[1] }],
    });
    renderPage();
    const table = await screen.findByRole('table', { name: 'Items and rates' });
    expect(within(table).getByRole('columnheader', { name: 'Damage rate' })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'Short rate' })).toBeInTheDocument();
    const row = await within(table).findByRole('row', { name: /Ladder 1.5m/ });
    expect(within(row).getByText('₹400')).toBeInTheDocument();
    expect(within(row).getByText('₹1,450')).toBeInTheDocument();
    const bare = within(table).getByRole('row', { name: /Prop 3m/ });
    // damage <- item.damageRate, short <- item.costPrice
    expect(await within(bare).findByText('₹300')).toBeInTheDocument();
    expect(within(bare).getByText('₹900')).toBeInTheDocument();
  });

  it('shows Not added when neither the line nor the inventory has a loss rate', async () => {
    useApi({ rates: [{ ...rates[0] }] });
    renderPage();
    const table = await screen.findByRole('table', { name: 'Items and rates' });
    const row = await within(table).findByRole('row', { name: /Ladder 1.5m/ });
    expect(within(row).getAllByText('Not added')).toHaveLength(2);
  });

  it('links to the quotation the agreement was created from', async () => {
    useApi({ agreement: makeAgreement({ quotationId: 'q1' }) });
    server.use(
      http.get(apiUrl('/businesses/biz-1/quotations/q1'), () =>
        ok({ _id: 'q1', quotationNumber: 'QT/26-27/0007' })
      )
    );
    renderPage();
    const link = await screen.findByRole('link', { name: 'QT/26-27/0007' });
    expect(link).toHaveAttribute('href', '/quotations/q1');
  });

  it('Edit sends an edited damage rate', async () => {
    useApi({ rates: [{ ...rates[0], damageRate: 400, shortRate: 1450 }] });
    const rateBodies = capturePatch(`${BASE}/rates/i1`);
    const { user } = renderPage();
    const dialog = await openEdit(user);
    const damage = await within(dialog).findByLabelText('Ladder 1.5m damage rate');
    expect(damage).toHaveValue(400);
    await user.clear(damage);
    await user.type(damage, '450');
    await user.click(within(dialog).getByRole('button', { name: 'Save agreement' }));
    await waitFor(() => expect(rateBodies).toHaveLength(1));
    expect(rateBodies).toEqual([{ damageRate: 450 }]);
  });

  async function openEdit(user: ReturnType<typeof renderPage>['user']) {
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    return screen.findByRole('dialog', { name: 'Edit agreement' });
  }

  it('Edit saves period and terms in one update and each changed rate on its own', async () => {
    useApi();
    const agreementBodies = capturePatch(BASE);
    const rateBodies = capturePatch(`${BASE}/rates/i1`);
    const { user } = renderPage();
    const dialog = await openEdit(user);
    const due = within(dialog).getByLabelText('Payment due days');
    await user.clear(due);
    await user.type(due, '45');
    const start = within(dialog).getByLabelText(/Start date/);
    fireEvent.change(start, { target: { value: '2025-05-01' } });
    const rate = await within(dialog).findByLabelText('Ladder 1.5m rate per day');
    expect(rate).toHaveAttribute('inputmode', 'decimal');
    await user.clear(rate);
    await user.type(rate, '7.5');
    const opening = within(dialog).getByLabelText('Ladder 1.5m opening stock');
    await user.clear(opening);
    await user.type(opening, '12');
    await user.click(within(dialog).getByRole('button', { name: 'Save agreement' }));
    await waitFor(() => expect(rateBodies).toHaveLength(1));
    expect(agreementBodies).toEqual([{ startDate: '2025-05-01', terms: { paymentDueDays: 45 } }]);
    expect(rateBodies).toEqual([{ ratePerDay: 7.5, openingBalance: 12 }]);
    expect(await screen.findByText('Agreement saved')).toBeInTheDocument();
  });

  it('shows the impact on bills before saving a rate change', async () => {
    useApi();
    const calls: Array<{ dryRun: boolean; body: unknown }> = [];
    server.use(
      http.patch(apiUrl(`${BASE}/rates/i1`), async ({ request }) => {
        const dryRun = new URL(request.url).searchParams.get('dryRun') === 'true';
        calls.push({ dryRun, body: await request.json() });
        if (dryRun) {
          return ok({
            dryRun: true,
            report: {
              affected: [{ billId: 'b1', billNumber: 'INV-1', status: 'draft', issued: false }],
              negative: [],
              requiresReason: false,
              blocked: null,
            },
          });
        }
        return ok(makeAgreement());
      })
    );
    const { user } = renderPage();
    const dialog = await openEdit(user);
    const rate = await within(dialog).findByLabelText('Ladder 1.5m rate per day');
    await user.clear(rate);
    await user.type(rate, '8');
    await user.click(within(dialog).getByRole('button', { name: 'Save agreement' }));
    expect(await screen.findByText('Not sent yet (1)')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save change' }));
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[1]).toEqual({ dryRun: false, body: { ratePerDay: 8 } });
  });

  it('falls back to the agreement rates when the item details have not loaded', async () => {
    useApi({ rates: [] });
    const bodies = capturePatch(`${BASE}/rates/i1`);
    const { user } = renderPage();
    const table = await screen.findByRole('table', { name: 'Items and rates' });
    expect(within(table).getByRole('row', { name: /i1/ })).toBeInTheDocument();
    const dialog = await openEdit(user);
    const rate = within(dialog).getByLabelText('i1 rate per day');
    await user.clear(rate);
    await user.type(rate, '6');
    await user.click(within(dialog).getByRole('button', { name: 'Save agreement' }));
    await waitFor(() => expect(bodies).toEqual([{ ratePerDay: 6 }]));
  });

  it('refuses an emptied rate or payment due days instead of saving 0', async () => {
    useApi();
    const agreementBodies = capturePatch(BASE);
    const rateBodies = capturePatch(`${BASE}/rates/i1`);
    const { user } = renderPage();
    const dialog = await openEdit(user);
    await user.clear(await within(dialog).findByLabelText('Ladder 1.5m rate per day'));
    await user.clear(within(dialog).getByLabelText('Ladder 1.5m opening stock'));
    await user.clear(within(dialog).getByLabelText('Payment due days'));
    await user.click(within(dialog).getByRole('button', { name: 'Save agreement' }));
    expect((await within(dialog).findAllByText('Enter a rate')).length).toBeGreaterThan(0);
    expect(within(dialog).getAllByText('Enter a number').length).toBeGreaterThan(0);
    expect(agreementBodies).toEqual([]);
    expect(rateBodies).toEqual([]);
  });

  it('keeps Save disabled while the rate updates run', async () => {
    useApi();
    let release!: () => void;
    const held = new Promise<void>(r => (release = r));
    let calls = 0;
    server.use(
      http.patch(apiUrl(`${BASE}/rates/i1`), async () => {
        calls += 1;
        await held;
        return ok(makeAgreement());
      })
    );
    const { user } = renderPage();
    const dialog = await openEdit(user);
    const rate = await within(dialog).findByLabelText('Ladder 1.5m rate per day');
    await user.clear(rate);
    await user.type(rate, '9');
    const save = within(dialog).getByRole('button', { name: 'Save agreement' });
    await user.click(save);
    await waitFor(() => expect(calls).toBe(1));
    expect(save).toBeDisabled();
    release();
    expect(await screen.findByText('Agreement saved')).toBeInTheDocument();
  });

  it('refuses an end before the start without saving', async () => {
    useApi();
    const bodies = capturePatch(BASE);
    const { user } = renderPage();
    const dialog = await openEdit(user);
    fireEvent.change(within(dialog).getByLabelText(/End date/), {
      target: { value: '2025-01-01' },
    });
    await user.click(within(dialog).getByRole('button', { name: 'Save agreement' }));
    expect(
      (await within(dialog).findAllByText(/End date is before the start date/)).length
    ).toBeGreaterThan(0);
    expect(bodies).toEqual([]);
  });

  it('shows an empty state without rates', async () => {
    useApi({ rates: [], agreement: makeAgreement({ rates: [] }) });
    renderPage();
    expect(await screen.findByText('No items or rates yet')).toBeInTheDocument();
  });

  it('changes the status from More', async () => {
    useApi();
    const bodies = capturePatch(BASE);
    const { user } = renderPage();
    await user.click(await screen.findByRole('button', { name: 'More actions' }));
    expect(screen.queryByRole('menuitem', { name: 'Mark active' })).not.toBeInTheDocument();
    const items = screen.getAllByRole('menuitem').map(m => m.textContent);
    expect(items).toEqual(['Mark expired', 'Mark terminated', 'Close site']);
    await user.click(screen.getByRole('menuitem', { name: 'Mark expired' }));
    await waitFor(() => expect(bodies).toEqual([{ status: 'expired' }]));
    expect(await screen.findByText('Status changed')).toBeInTheDocument();
  });

  it('lists items at the site', async () => {
    useApi();
    const { user } = renderPage();
    await openTab(user, /^Site items/);
    const table = screen.getByRole('table', { name: 'Items at site' });
    const row = within(table).getByRole('row', { name: /Ladder 1.5m/ });
    expect(within(row).getByText('24').closest('td')).toHaveClass('mono', 'right');
  });

  it('flags a negative count at the site', async () => {
    useApi();
    server.use(
      http.get(apiUrl('/businesses/biz-1/challans/items-with-party/p1'), () =>
        ok([{ itemId: 'i9', itemName: 'Inner 2 mtr', quantity: -18 }])
      )
    );
    const { user } = renderPage();
    await openTab(user, /^Site items/);
    const table = await screen.findByRole('table', { name: 'Items at site' });
    expect(within(table).getByText('-18').closest('td')).toHaveClass('tone-negative');
    expect(screen.getByText('Some counts are below zero')).toBeInTheDocument();
  });

  it('lists challans and opens one on row click', async () => {
    useApi();
    const { user } = renderPage();
    await openTab(user, /^Challans/);
    const table = screen.getByRole('table', { name: 'Challans' });
    const row = within(table).getByRole('row', { name: /D-2026-27-0001/ });
    expect(within(row).getByText('Delivery')).toBeInTheDocument();
    expect(within(row).getByText('10 Nov 2025')).toBeInTheDocument();
    expect(within(row).getByText('2').closest('td')).toHaveClass('mono', 'right');
    expect(within(row).getByText('Confirmed')).toBeInTheDocument();
    expect(within(row).getByRole('link', { name: 'D-2026-27-0001' })).toHaveAttribute(
      'href',
      '/challans/c1'
    );
    await user.click(within(row).getByText('10 Nov 2025'));
    expect(await screen.findByText('challan page')).toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent('/challans/c1');
    expect(JSON.parse(screen.getByTestId('state').textContent ?? '').recordNav).toEqual({
      paths: ['/challans/c1', '/challans/c2'],
      index: 0,
    });
  });

  it('shows empty states for site items and challans', async () => {
    useApi();
    server.use(
      http.get(apiUrl('/businesses/biz-1/challans/items-with-party/p1'), () => ok([])),
      http.get(apiUrl('/businesses/biz-1/challans'), () => paged([]))
    );
    const { user } = renderPage();
    await openTab(user, /^Site items/);
    expect(await screen.findByText('No items at this site')).toBeInTheDocument();
    await openTab(user, /^Challans/);
    expect(await screen.findByText('No challans yet')).toBeInTheDocument();
  });

  it('loads the change history', async () => {
    useApi();
    let historyUrl = '';
    server.use(
      http.get(apiUrl('/businesses/biz-1/audit-logs/agreement/AG-001'), ({ request }) => {
        historyUrl = request.url;
        return paged([]);
      })
    );
    const { user } = renderPage();
    await openTab(user, /^History/);
    await waitFor(() => expect(historyUrl).toContain('/audit-logs/agreement/AG-001'));
  });
});

describe('AgreementDetailPage change rates', () => {
  it('changes rates from an active agreement and opens the new agreement', async () => {
    useApi();
    const bodies: unknown[] = [];
    server.use(
      http.post(apiUrl(`${BASE}/change-rates`), async ({ request }) => {
        bodies.push(await request.json());
        return HttpResponse.json(
          {
            success: true,
            data: {
              previous: makeAgreement({ status: 'expired', nextAgreementId: 'AG-002' }),
              agreement: makeAgreement({ agreementId: 'AG-002', previousAgreementId: 'AG-001' }),
            },
          },
          { status: 201 }
        );
      }),
      http.get(apiUrl('/businesses/biz-1/agreements/AG-002'), () =>
        ok(makeAgreement({ agreementId: 'AG-002', previousAgreementId: 'AG-001' }))
      ),
      http.get(apiUrl('/businesses/biz-1/agreements/AG-002/rates'), () => ok(rates))
    );
    const { user } = renderPage();

    await user.click(await screen.findByRole('button', { name: 'Change rates' }));
    const dialog = await screen.findByRole('dialog');
    // a line without its own damage/short rate hints at the item's own rates
    expect(within(dialog).getByLabelText('Damage rate for Prop 3m')).toHaveAccessibleDescription(
      'Item default ₹300'
    );
    expect(within(dialog).getByLabelText('Short rate for Prop 3m')).toHaveAccessibleDescription(
      'Item default ₹900'
    );
    fireEvent.change(within(dialog).getByLabelText(/New rates from/), {
      target: { value: '2026-09-01' },
    });
    await user.clear(within(dialog).getByLabelText('New rate for Ladder 1.5m'));
    await user.type(within(dialog).getByLabelText('New rate for Ladder 1.5m'), '6');
    await user.click(within(dialog).getByRole('button', { name: 'Change rates' }));

    // the new agreement's page links back to the one it replaced
    expect(await screen.findByRole('link', { name: 'AG-001' })).toHaveAttribute(
      'href',
      '/agreements/AG-001'
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(bodies).toEqual([
      { effectiveDate: '2026-09-01', rates: [{ itemId: 'i1', ratePerDay: 6 }] },
    ]);
  });

  it("shows the server's reason when the change is refused", async () => {
    useApi();
    server.use(
      http.post(apiUrl(`${BASE}/change-rates`), () =>
        HttpResponse.json(
          {
            success: false,
            error: { message: 'Delete bill(s) B-9 first: they cover 2026-09-01 or later' },
          },
          { status: 409 }
        )
      )
    );
    const { user } = renderPage();

    await user.click(await screen.findByRole('button', { name: 'Change rates' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/New rates from/), {
      target: { value: '2026-09-01' },
    });
    await user.click(within(dialog).getByRole('button', { name: 'Change rates' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('B-9');
  });

  it('links an expired agreement to the one that replaced it, without a change rates button', async () => {
    useApi({
      agreement: makeAgreement({
        status: 'expired',
        endDate: '2026-08-31T00:00:00.000Z',
        nextAgreementId: 'AG-002',
      }),
    });
    renderPage();

    expect(await screen.findByRole('link', { name: 'AG-002' })).toHaveAttribute(
      'href',
      '/agreements/AG-002'
    );
    expect(screen.queryByRole('button', { name: 'Change rates' })).not.toBeInTheDocument();
  });

  it('links a successor to the agreement it replaced', async () => {
    useApi({ agreement: makeAgreement({ previousAgreementId: 'AG-000' }) });
    renderPage();

    expect(await screen.findByRole('link', { name: 'AG-000' })).toHaveAttribute(
      'href',
      '/agreements/AG-000'
    );
  });
});

describe('AgreementDetailPage challans by site', () => {
  it("shows the site's challans from the agreement's start, including ones still on the old agreement", async () => {
    const next = makeAgreement({
      agreementId: 'AG-002',
      startDate: '2026-09-01T00:00:00.000Z',
      previousAgreementId: 'AG-001',
    });
    const old = makeAgreement({
      status: 'expired',
      endDate: '2026-08-31T00:00:00.000Z',
      nextAgreementId: 'AG-002',
    });
    const siteChallans = [
      {
        _id: 'a',
        agreementId: 'AG-001',
        challanNumber: 'D-2026-27-0010',
        type: 'delivery',
        date: '2026-08-20T00:00:00.000Z',
        items: [{}],
        status: 'confirmed',
      },
      {
        _id: 'b',
        agreementId: 'AG-001',
        challanNumber: 'D-2026-27-0011',
        type: 'delivery',
        date: '2026-09-03T00:00:00.000Z',
        items: [{}],
        status: 'confirmed',
      },
      {
        _id: 'c',
        agreementId: 'AG-002',
        challanNumber: 'R-2026-27-0012',
        type: 'return',
        date: '2026-09-10T00:00:00.000Z',
        items: [{}],
        status: 'confirmed',
      },
      {
        _id: 'd',
        agreementId: 'AG-OTHER',
        challanNumber: 'D-2026-27-0013',
        type: 'delivery',
        date: '2026-09-05T00:00:00.000Z',
        items: [{}],
        status: 'confirmed',
      },
    ] as unknown as Challan[];
    useApi({ agreement: next });
    server.use(
      http.get(apiUrl('/businesses/biz-1/agreements/AG-002'), () => ok(next)),
      http.get(apiUrl('/businesses/biz-1/agreements/AG-002/rates'), () => ok(rates)),
      http.get(apiUrl('/businesses/biz-1/challans/items-with-party/p1'), () => ok(itemsAtSite)),
      http.get(apiUrl('/businesses/biz-1/challans'), () => paged(siteChallans)),
      http.get(apiUrl('/businesses/biz-1/agreements'), () =>
        ok([old, next, makeAgreement({ agreementId: 'AG-OTHER', siteCode: 'S2' })])
      )
    );
    const { user } = renderWithProviders(
      <Routes>
        <Route path="/agreements/:agreementId" element={<AgreementDetailPage />} />
      </Routes>,
      { preloadedState: signedIn(), route: '/agreements/AG-002' }
    );

    await user.click(await screen.findByRole('tab', { name: /Challans 2/ }));

    const table = screen.getByRole('table', { name: 'Challans' });
    expect(within(table).getByText('D-2026-27-0011')).toBeInTheDocument();
    expect(within(table).getByText('R-2026-27-0012')).toBeInTheDocument();
    expect(within(table).queryByText('D-2026-27-0010')).not.toBeInTheDocument();
    expect(within(table).queryByText('D-2026-27-0013')).not.toBeInTheDocument();
  });
});

describe('AgreementDetailPage closed financial year', () => {
  const MESSAGE =
    "FY 2025-26 is closed for this site. Anything dated on or before 31 Mar 2026 can't be changed.";

  function closedSite() {
    const seen: URLSearchParams[] = [];
    server.use(
      http.get(apiUrl('/businesses/biz-1/year-close/site'), ({ request }) => {
        seen.push(new URL(request.url).searchParams);
        return ok({
          closedThrough: {
            fy: '2025-26',
            date: '2026-03-31T00:00:00.000Z',
            lockedThrough: '2026-03-31T00:00:00.000Z',
          },
        });
      })
    );
    return seen;
  }

  async function editDialog(user: ReturnType<typeof renderPage>['user']) {
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    return screen.findByRole('dialog', { name: 'Edit agreement' });
  }

  it('locks rates, opening stock and the start of an agreement that starts in the closed year', async () => {
    useApi();
    const seen = closedSite();
    const { user } = renderPage();

    expect(await screen.findByText(MESSAGE)).toBeInTheDocument();
    expect(seen[0].get('partyId')).toBe('p1');
    expect(seen[0].get('agreementId')).toBe('AG-001');
    const dialog = await editDialog(user);
    expect(await within(dialog).findByLabelText('Ladder 1.5m rate per day')).toBeDisabled();
    expect(within(dialog).getByLabelText('Ladder 1.5m opening stock')).toBeDisabled();
    expect(within(dialog).getByLabelText(/Start date/)).toBeDisabled();
    // An open end can still be set after the closed year, and closing it dates today
    expect(within(dialog).getByLabelText(/End date/)).toBeEnabled();
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await user.click(screen.getByRole('button', { name: 'More actions' }));
    expect(screen.getByRole('menuitem', { name: 'Mark expired' })).not.toHaveAttribute(
      'aria-disabled'
    );
  });

  it('lets rates change from 1 Apr but refuses 31 Mar in the change rates form', async () => {
    useApi();
    closedSite();
    const bodies: unknown[] = [];
    server.use(
      http.post(apiUrl(`${BASE}/change-rates`), async ({ request }) => {
        bodies.push(await request.json());
        return ok({
          previous: makeAgreement({ status: 'expired' }),
          agreement: makeAgreement({ agreementId: 'AG-002' }),
        });
      }),
      http.get(apiUrl('/businesses/biz-1/agreements/AG-002'), () =>
        ok(makeAgreement({ agreementId: 'AG-002' }))
      ),
      http.get(apiUrl('/businesses/biz-1/agreements/AG-002/rates'), () => ok(rates))
    );
    const { user } = renderPage();
    await screen.findByText(MESSAGE);

    await user.click(screen.getByRole('button', { name: 'Change rates' }));
    const dialog = await screen.findByRole('dialog');
    const date = within(dialog).getByLabelText(/New rates from/);
    fireEvent.change(date, { target: { value: '2026-03-31' } });
    await user.click(within(dialog).getByRole('button', { name: 'Change rates' }));
    expect(await within(dialog).findByText(MESSAGE)).toBeInTheDocument();
    expect(bodies).toEqual([]);

    fireEvent.change(date, { target: { value: '2026-04-01' } });
    await user.click(within(dialog).getByRole('button', { name: 'Change rates' }));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toMatchObject({ effectiveDate: '2026-04-01' });
    expect(await screen.findByRole('heading', { name: 'AG-002', level: 1 })).toBeVisible();
  });

  it('keeps a successor from 1 Apr editable, except the opening stock dated at the site start', async () => {
    const successor = makeAgreement({
      startDate: '2026-04-01T00:00:00.000Z',
      previousAgreementId: 'AG-000',
    });
    useApi({ agreement: successor });
    server.use(
      http.get(apiUrl('/businesses/biz-1/agreements'), () =>
        ok([
          makeAgreement({
            agreementId: 'AG-000',
            status: 'expired',
            endDate: '2026-03-31T00:00:00.000Z',
          }),
          successor,
        ])
      )
    );
    closedSite();
    const { user } = renderPage();

    expect(await screen.findByText(MESSAGE)).toBeInTheDocument();
    const dialog = await editDialog(user);
    expect(await within(dialog).findByLabelText('Ladder 1.5m rate per day')).toBeEnabled();
    expect(within(dialog).getByLabelText('Ladder 1.5m opening stock')).toBeDisabled();
    expect(within(dialog).getByLabelText(/Start date/)).toBeEnabled();
  });

  it('shows no lock for an agreement and site that start on 1 Apr', async () => {
    useApi({ agreement: makeAgreement({ startDate: '2026-04-01T00:00:00.000Z' }) });
    const seen = closedSite();
    const { user } = renderPage();

    await waitFor(() => expect(seen).toHaveLength(1));
    const dialog = await editDialog(user);
    expect(await within(dialog).findByLabelText('Ladder 1.5m rate per day')).toBeEnabled();
    expect(within(dialog).getByLabelText('Ladder 1.5m opening stock')).toBeEnabled();
    expect(screen.queryByText(MESSAGE)).not.toBeInTheDocument();
  });

  it('refuses to extend or resume an agreement that ended before 31 Mar', async () => {
    useApi({
      agreement: makeAgreement({ status: 'expired', endDate: '2026-03-30T00:00:00.000Z' }),
    });
    closedSite();
    const { user } = renderPage();

    await screen.findByText(MESSAGE);
    const dialog = await editDialog(user);
    expect(within(dialog).getByLabelText(/End date/)).toBeDisabled();
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await user.click(screen.getByRole('button', { name: 'More actions' }));
    const active = screen.getByRole('menuitem', { name: 'Mark active' });
    expect(active).toHaveAttribute('aria-disabled', 'true');
    expect(active).toHaveAttribute('title', 'The year is closed for this site');
  });

  it('an active agreement with an end typed in the closed year: end editable, closing it refused', async () => {
    useApi({ agreement: makeAgreement({ endDate: '2026-03-15T00:00:00.000Z' }) });
    closedSite();
    const { user } = renderPage();

    await screen.findByText(MESSAGE);
    // It kept billing past that end, so moving the end changes nothing billed
    const dialog = await editDialog(user);
    expect(within(dialog).getByLabelText(/End date/)).toBeEnabled();
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await user.click(screen.getByRole('button', { name: 'More actions' }));
    expect(screen.getByRole('menuitem', { name: 'Mark expired' })).toHaveAttribute(
      'aria-disabled',
      'true'
    );
  });

  it('lets an agreement that ended on 31 Mar be extended or resumed', async () => {
    useApi({
      agreement: makeAgreement({ status: 'expired', endDate: '2026-03-31T00:00:00.000Z' }),
    });
    const bodies = capturePatch(BASE);
    closedSite();
    const { user } = renderPage();

    await screen.findByText(MESSAGE);
    await user.click(screen.getByRole('button', { name: 'More actions' }));
    const active = screen.getByRole('menuitem', { name: 'Mark active' });
    expect(active).not.toHaveAttribute('aria-disabled');
    await user.click(active);
    await waitFor(() => expect(bodies).toEqual([{ status: 'active' }]));
  });
});

describe('AgreementDetailPage site closing', () => {
  const closure: SiteClosure = {
    _id: 'sc1',
    businessId: 'biz-1',
    partyId: 'p1',
    agreementId: 'AG-001',
    agreementIds: ['AG-001'],
    siteCode: 'S1',
    windowFrom: '2026-11-01T00:00:00.000Z',
    closeDate: '2026-12-10T00:00:00.000Z',
    lostRent: [],
    lostRentTotal: 800,
    items: [],
    returnChallanId: 'c2',
    money: [],
    previousStatus: 'active',
    reason: 'Client stopped paying',
    closedBy: { userId: 'u1' },
    createdAt: '2026-12-10T10:00:00.000Z',
    updatedAt: '2026-12-10T10:00:00.000Z',
  };

  it('offers Close site from More for an owner', async () => {
    useApi();
    server.use(
      http.get(apiUrl('/businesses/biz-1/site-closures/preview'), () =>
        HttpResponse.json({ success: false, error: { message: 'Nope' } }, { status: 409 })
      )
    );
    const { user } = renderPage();
    await screen.findByRole('heading', { name: 'AG-001' });
    await user.click(await screen.findByRole('button', { name: 'More actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Close site' }));
    expect(
      await screen.findByRole('dialog', { name: 'Close Mehta Builders · S1' })
    ).toBeInTheDocument();
  });

  it('shows Closed, the summary and Reopen site; reopening calls DELETE and toasts', async () => {
    useApi({ agreement: makeAgreement({ status: 'terminated' }), closure });
    let deleted = false;
    server.use(
      http.delete(apiUrl('/businesses/biz-1/site-closures/sc1'), () => {
        deleted = true;
        return ok(null);
      })
    );
    const { user } = renderPage();
    expect(await screen.findByText('Site closed')).toBeInTheDocument();
    expect(screen.getAllByText('Closed').length).toBeGreaterThan(0);
    expect(screen.getByText('Client stopped paying')).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'More actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Reopen site' }));
    const dialog = await screen.findByRole('dialog', { name: 'Reopen site?' });
    await user.click(within(dialog).getByRole('button', { name: 'Reopen site' }));
    await waitFor(() => expect(deleted).toBe(true));
    expect(await screen.findByText('Site reopened')).toBeInTheDocument();
  });

  it('offers no edit, status change or rate change on a closed site', async () => {
    useApi({ agreement: makeAgreement({ status: 'terminated' }), closure });
    const { user } = renderPage();
    expect(await screen.findByText('Site closed')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Change rates' })).not.toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'More actions' }));
    const items = (await screen.findAllByRole('menuitem')).map(i => i.textContent);
    expect(items.some(t => t?.startsWith('Mark '))).toBe(false);
    expect(items).toContain('Reopen site');
  });

  it('offers neither to staff', async () => {
    role.canManage = false;
    useApi();
    const { user } = renderPage();
    await screen.findByRole('heading', { name: 'AG-001' });
    await user.click(await screen.findByRole('button', { name: 'More actions' }));
    expect(await screen.findAllByRole('menuitem')).not.toHaveLength(0);
    expect(screen.queryByRole('menuitem', { name: 'Close site' })).not.toBeInTheDocument();
    role.canManage = true;
  });
});
