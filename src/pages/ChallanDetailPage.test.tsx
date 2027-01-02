import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { Route, Routes } from 'react-router-dom';
import { ChallanDetailPage } from './ChallanDetailPage';
import { KeyedByParam } from '../components/KeyedByParam';
import { renderWithProviders, signedIn } from '../test/render';
import { actAs } from '../test/role';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';
import type { Challan, Inventory, Party } from '../types';

const BASE = '/businesses/biz-1/challans/c1';

const makeChallan = (over: Partial<Challan> = {}): Challan =>
  ({
    _id: 'c1',
    businessId: 'biz-1',
    challanNumber: 'R-2026-27-0003',
    type: 'return',
    partyId: 'p1',
    agreementId: 'AG-001',
    date: '2025-11-10T00:00:00.000Z',
    items: [
      { itemId: 'i1', itemName: 'Ladder 1.5m', quantity: 10 },
      { itemId: 'i2', itemName: 'Prop 3m', quantity: 5 },
    ],
    damagedItems: [
      {
        itemId: 'i1',
        itemName: 'Ladder 1.5m',
        quantity: 2,
        damageRate: 150,
        note: 'Bent rung',
        lossType: 'damage',
      },
      {
        itemId: 'i2',
        itemName: 'Prop 3m',
        quantity: 1,
        damageRate: 1250.5,
        lossType: 'need_repair',
      },
    ],
    status: 'draft',
    notes: 'Returned in the evening',
    transporterName: 'Shree Transport',
    vehicleNumber: 'MH12AB1234',
    cartageCharge: 1500,
    createdAt: '2025-11-10T08:30:00.000Z',
    updatedAt: '2025-11-10T08:30:00.000Z',
    ...over,
  }) as Challan;

const inventory = [
  {
    _id: 'i1',
    name: 'Ladder 1.5m',
    code: 'LAD',
    unit: 'pcs',
    totalQuantity: 100,
    quantityHistory: [],
    damageRate: 150,
    costPrice: 900,
  },
  {
    _id: 'i3',
    name: 'Clamp',
    code: 'CLP',
    unit: 'pcs',
    totalQuantity: 50,
    quantityHistory: [],
    damageRate: 20,
    costPrice: 80,
  },
] as unknown as Inventory[];

const paged = <T,>(data: T[]) =>
  HttpResponse.json({
    success: true,
    data,
    pagination: { page: 1, pageSize: 100, total: data.length, totalPages: 1 },
  });

function useApi(challan: Challan = makeChallan()) {
  server.use(
    http.get(apiUrl('/businesses'), () => ok([])),
    http.get(apiUrl(BASE), () => ok(challan)),
    http.get(apiUrl('/businesses/biz-1/parties'), () =>
      ok([{ _id: 'p1', name: 'Mehta Builders' }] as Party[])
    ),
    http.get(apiUrl('/businesses/biz-1/inventory'), () => paged(inventory))
  );
}

/** Captures bodies sent with `method` to `path`; replies with the challan. */
function capture(method: 'patch' | 'post' | 'put' | 'delete', path: string) {
  const bodies: unknown[] = [];
  server.use(
    http[method](apiUrl(path), async ({ request }) => {
      bodies.push(method === 'delete' ? null : await request.json());
      return ok(makeChallan());
    })
  );
  return bodies;
}

function renderPage() {
  return renderWithProviders(
    <Routes>
      <Route path="/challans/:challanId" element={<ChallanDetailPage />} />
      <Route path="*" element={<div>elsewhere</div>} />
    </Routes>,
    { preloadedState: signedIn(), route: '/challans/c1' }
  );
}

async function openTab(user: ReturnType<typeof renderPage>['user'], name: RegExp) {
  await user.click(await screen.findByRole('tab', { name }));
}

async function openMore(user: ReturnType<typeof renderPage>['user']) {
  await user.click(await screen.findByRole('button', { name: 'More actions' }));
}

async function openEdit(user: ReturnType<typeof renderPage>['user']) {
  await user.click(await screen.findByRole('button', { name: 'Edit' }));
  return screen.findByRole('dialog', { name: 'Edit challan R-2026-27-0003' });
}

const fail = (status: number, message: string) =>
  HttpResponse.json({ success: false, error: { message } }, { status });

afterEach(() => vi.restoreAllMocks());

describe('ChallanDetailPage record navigation', () => {
  it('steps through the list it was opened from', async () => {
    useApi();
    renderWithProviders(
      <Routes>
        <Route path="/challans/:challanId" element={<ChallanDetailPage />} />
      </Routes>,
      {
        preloadedState: signedIn(),
        route: '/challans/c1',
        routeState: { recordNav: { paths: ['/challans/c1', '/challans/c2'], index: 0 } },
      }
    );
    expect(await screen.findByRole('button', { name: 'Next challan' })).toBeEnabled();
  });

  it('closes the edit dialog when stepping to the next record', async () => {
    useApi();
    server.use(http.get(apiUrl('/businesses/biz-1/challans/c2'), () => ok(makeChallan())));
    const { user } = renderWithProviders(
      <Routes>
        <Route
          path="/challans/:challanId"
          element={
            <KeyedByParam param="challanId">
              <ChallanDetailPage />
            </KeyedByParam>
          }
        />
      </Routes>,
      {
        preloadedState: signedIn(),
        route: '/challans/c1',
        routeState: { recordNav: { paths: ['/challans/c1', '/challans/c2'], index: 0 } },
      }
    );
    await user.click(await screen.findByRole('button', { name: 'Next challan' }));
    expect(await screen.findByRole('heading', { name: 'R-2026-27-0003' })).toBeVisible();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('ChallanDetailPage site closure challan', () => {
  it('shows written-off lines and locks the challan with no Edit', async () => {
    useApi(
      makeChallan({
        status: 'confirmed',
        siteClosureId: 'sc1',
        damagedItems: [
          {
            itemId: 'i1',
            itemName: 'Ladder 1.5m',
            quantity: 4,
            damageRate: 0,
            lossType: 'written_off',
          },
        ],
      })
    );
    renderPage();
    expect(
      await screen.findByText('Made by closing the site: reopen the site to change it')
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect((await screen.findAllByText('Written off')).length).toBeGreaterThan(0);
  });
});

describe('ChallanDetailPage', () => {
  it('shows a spinner while loading', () => {
    useApi();
    renderPage();
    expect(screen.getByText('Loading challan…')).toBeInTheDocument();
  });

  it('shows the error with a retry', async () => {
    useApi();
    server.use(http.get(apiUrl(BASE), () => fail(404, 'Challan not found')));
    renderPage();
    expect(await screen.findByText(/Challan not found/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Try again|Retry/ })).toBeInTheDocument();
  });

  it('renders the summary, tabs, items, transport and record info', async () => {
    useApi();
    renderPage();
    expect(await screen.findByRole('heading', { name: 'R-2026-27-0003', level: 1 })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Back to Challans' })).toHaveAttribute(
      'href',
      '/challans'
    );
    expect(screen.getAllByRole('tab').map(t => t.textContent)).toEqual(['Overview', 'History']);

    const strip = screen.getByLabelText('R-2026-27-0003 summary');
    expect(within(strip).getByText('Return')).toBeInTheDocument();
    expect(within(strip).getByText('10 Nov 2025')).toBeInTheDocument();
    expect(await within(strip).findByRole('link', { name: 'Mehta Builders' })).toHaveAttribute(
      'href',
      '/parties/p1'
    );
    expect(within(strip).getByRole('link', { name: 'AG-001' })).toHaveAttribute(
      'href',
      '/agreements/AG-001'
    );
    expect(within(strip).getByText('15')).toHaveClass('mono');

    const itemsCard = screen.getByRole('heading', { name: /^Items/ }).closest('section')!;
    expect(within(itemsCard).getByText('Total', { exact: false })).toHaveTextContent('Total 15');

    const items = screen.getByRole('table', { name: 'Items' });
    expect(within(items).getByRole('row', { name: /Ladder 1.5m/ })).toHaveTextContent('10');
    expect(within(items).queryByRole('button')).not.toBeInTheDocument();

    const transport = screen.getByRole('heading', { name: 'Transport' }).closest('section')!;
    expect(within(transport).getByText('Shree Transport')).toBeVisible();
    expect(within(transport).getByText('MH12AB1234')).toHaveClass('mono');
    expect(within(transport).getByText('₹1,500')).toHaveClass('mono');
    expect(within(transport).getAllByText('Not added')).toHaveLength(2);
    expect(screen.getByText('Returned in the evening')).toBeInTheDocument();

    const info = screen.getByRole('heading', { name: 'Record info' }).closest('section')!;
    expect(within(info).getByText('R-2026-27-0003')).toHaveClass('mono');
    expect(within(info).getByText('10 Nov 2025, 08:30')).toBeInTheDocument();
  });

  it('shows the signature when present', async () => {
    useApi(makeChallan({ signature: 'R. Mehta' }));
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Signature' })).toBeInTheDocument();
    expect(screen.getByText('R. Mehta')).toBeInTheDocument();
  });

  it('confirms a draft after the confirmation dialog', async () => {
    useApi();
    const bodies = capture('post', `${BASE}/confirm`);
    const { user } = renderPage();

    await user.click(await screen.findByRole('button', { name: 'Confirm' }));
    const dialog = await screen.findByRole('dialog', { name: 'Confirm challan R-2026-27-0003?' });
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(bodies).toEqual([]);

    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await user.click(await screen.findByRole('button', { name: 'Confirm challan' }));
    await waitFor(() => expect(bodies).toEqual([{ confirmedBy: 'Unknown' }]));
    expect(await screen.findByText('Challan confirmed')).toBeInTheDocument();
  });

  it('shows a toast when confirming fails', async () => {
    useApi();
    server.use(http.post(apiUrl(`${BASE}/confirm`), () => fail(400, 'Stock short')));
    const { user } = renderPage();
    await user.click(await screen.findByRole('button', { name: 'Confirm' }));
    await user.click(await screen.findByRole('button', { name: 'Confirm challan' }));
    expect(await screen.findByText(/Stock short/)).toBeInTheDocument();
  });

  it('deletes a draft from More after the dialog and goes back to the list', async () => {
    useApi();
    let deletes = 0;
    server.use(
      http.delete(apiUrl(BASE), () => {
        deletes++;
        return ok({ id: 'c1' });
      })
    );
    const { user } = renderPage();

    await openMore(user);
    expect(screen.getAllByRole('menuitem').map(m => m.textContent)).toEqual([
      'Download PDF',
      'Delete draft',
    ]);
    await user.click(screen.getByRole('menuitem', { name: 'Delete draft' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete draft R-2026-27-0003?' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete draft' }));
    expect(await screen.findByText('elsewhere')).toBeInTheDocument();
    expect(deletes).toBe(1);
  });

  it('shows a toast when deleting a draft fails', async () => {
    useApi();
    server.use(http.delete(apiUrl(BASE), () => fail(409, 'Nope')));
    const { user } = renderPage();
    await openMore(user);
    await user.click(screen.getByRole('menuitem', { name: 'Delete draft' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete draft R-2026-27-0003?' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete draft' }));
    expect(await screen.findByText(/Nope/)).toBeInTheDocument();
  });

  it('cancels a confirmed challan from More through the change gate', async () => {
    useApi(makeChallan({ status: 'confirmed' }));
    const calls: Array<{ dryRun: boolean; body: unknown }> = [];
    server.use(
      http.post(apiUrl(`${BASE}/cancel`), async ({ request }) => {
        const dryRun = new URL(request.url).searchParams.get('dryRun') === 'true';
        calls.push({ dryRun, body: await request.json() });
        if (dryRun) {
          return ok({
            dryRun: true,
            report: {
              affected: [{ billId: 'b9', billNumber: 'INV-9', status: 'sent', issued: true }],
              negative: [],
              requiresReason: true,
              blocked: null,
            },
          });
        }
        return ok(makeChallan({ status: 'cancelled' }));
      })
    );
    const { user } = renderPage();

    await openMore(user);
    expect(screen.getAllByRole('menuitem').map(m => m.textContent)).toEqual(['Cancel challan']);
    await user.click(screen.getByRole('menuitem', { name: 'Cancel challan' }));
    const dialog = await screen.findByRole('dialog', { name: 'Cancel challan R-2026-27-0003?' });
    await user.click(within(dialog).getByRole('button', { name: 'Cancel challan' }));

    expect(
      await screen.findByRole('dialog', { name: 'This change will update 1 bill' })
    ).toHaveTextContent('Cancelling challan R-2026-27-0003');
    await user.type(await screen.findByLabelText(/Why are you making/), 'Entered twice');
    await user.click(screen.getByRole('button', { name: 'Save change' }));
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(calls).toEqual([
      { dryRun: true, body: {} },
      { dryRun: false, body: { reason: 'Entered twice' } },
    ]);
    expect(await screen.findByText('Challan cancelled')).toBeInTheDocument();
  });

  it('shows a toast when cancelling fails', async () => {
    useApi(makeChallan({ status: 'confirmed' }));
    server.use(http.post(apiUrl(`${BASE}/cancel`), () => fail(500, 'Broken')));
    const { user } = renderPage();
    await openMore(user);
    await user.click(screen.getByRole('menuitem', { name: 'Cancel challan' }));
    const dialog = await screen.findByRole('dialog', { name: 'Cancel challan R-2026-27-0003?' });
    await user.click(within(dialog).getByRole('button', { name: 'Cancel challan' }));
    expect(await screen.findByText(/Broken/)).toBeInTheDocument();
  });

  it('makes Download PDF the primary action once the challan is confirmed', async () => {
    useApi(
      makeChallan({
        status: 'confirmed',
        confirmedBy: 'Asha',
        confirmedAt: '2025-11-11T10:05:00.000Z',
      })
    );
    renderPage();
    expect(await screen.findByRole('button', { name: 'Download PDF' })).toHaveClass('primary');
    expect(screen.queryByRole('button', { name: 'Confirm' })).not.toBeInTheDocument();
    expect(screen.getByText('Asha')).toBeInTheDocument();
    expect(screen.getByText('11 Nov 2025, 10:05')).toBeInTheDocument();
  });

  it('downloads the PDF from More on a draft', async () => {
    useApi();
    let pdfRequests = 0;
    server.use(
      http.get(apiUrl(`${BASE}/pdf`), () => {
        pdfRequests += 1;
        return new HttpResponse('%PDF', { headers: { 'Content-Type': 'application/pdf' } });
      })
    );
    const createObjectURL = vi.fn(() => 'blob:challan');
    const revokeObjectURL = vi.fn();
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const { user } = renderPage();

    await openMore(user);
    await user.click(screen.getByRole('menuitem', { name: 'Download PDF' }));
    await waitFor(() => expect(revokeObjectURL).toHaveBeenCalledWith('blob:challan'));
    expect(pdfRequests).toBe(1);
    expect(click).toHaveBeenCalled();
  });

  it('shows a toast when the PDF fails', async () => {
    useApi(makeChallan({ status: 'confirmed' }));
    server.use(http.get(apiUrl(`${BASE}/pdf`), () => fail(500, 'PDF broke')));
    const { user } = renderPage();
    await user.click(await screen.findByRole('button', { name: 'Download PDF' }));
    expect(await screen.findByRole('status')).toHaveTextContent(/./);
  });

  it('edits everything in one form and sends one PUT with what changed', async () => {
    useApi();
    const bodies = capture('put', BASE);
    const { user } = renderPage();
    const dialog = await openEdit(user);

    const date = within(dialog).getByLabelText(/^Date/);
    await user.clear(date);
    await user.type(date, '2025-11-12');
    const qty = within(dialog).getByRole('spinbutton', { name: 'Item 2 quantity' });
    await user.clear(qty);
    await user.type(qty, '7');

    await user.click(within(dialog).getByRole('button', { name: 'Add item' }));
    await user.type(within(dialog).getByLabelText('Item 3'), 'CLP');
    await user.click(await screen.findByRole('option', { name: /Clamp/ }));

    const lossType = within(dialog).getByRole('combobox', { name: 'Loss item 1 type' });
    await user.selectOptions(lossType, 'short');
    await user.click(within(dialog).getByRole('button', { name: 'Remove loss item 2' }));

    await user.click(within(dialog).getByText('Transport and notes'));
    await user.clear(within(dialog).getByLabelText('Transporter'));
    await user.clear(within(dialog).getByLabelText(/Cartage charge/));
    await user.type(within(dialog).getByLabelText(/Loading charge/), '200');

    await user.click(within(dialog).getByRole('button', { name: 'Save challan' }));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toEqual({
      date: '2025-11-12',
      items: [
        { itemId: 'i1', quantity: 10 },
        { itemId: 'i2', quantity: 7 },
        { itemId: 'i3', quantity: 1 },
      ],
      transporterName: '',
      cartageCharge: 0,
      loadingCharge: 200,
      damagedItems: [
        {
          itemId: 'i1',
          itemName: 'Ladder 1.5m',
          quantity: 2,
          damageRate: 900,
          lossType: 'short',
          note: 'Bent rung',
        },
      ],
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('Challan saved')).toBeInTheDocument();
  });

  it('blocks a save with a duplicate or unpicked item and points at it', async () => {
    useApi();
    const bodies = capture('put', BASE);
    const { user } = renderPage();
    const dialog = await openEdit(user);

    await user.click(within(dialog).getByRole('button', { name: 'Add item' }));
    await user.click(within(dialog).getByRole('button', { name: 'Save challan' }));
    expect(await within(dialog).findAllByText('Pick an item')).not.toHaveLength(0);

    await user.type(within(dialog).getByLabelText('Item 3'), 'LAD');
    await user.click(await screen.findByRole('option', { name: /Ladder 1.5m/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Save challan' }));
    expect(
      await within(dialog).findAllByText('An item is listed twice; combine its quantities')
    ).not.toHaveLength(0);
    expect(bodies).toEqual([]);
  });

  it('keeps the form open and shows the error when the save fails', async () => {
    useApi(makeChallan({ type: 'delivery', damagedItems: undefined }));
    server.use(http.put(apiUrl(BASE), () => fail(400, 'Insufficient quantity for Prop 3m')));
    const { user } = renderPage();
    const dialog = await openEdit(user);
    expect(within(dialog).queryByText('Loss items')).not.toBeInTheDocument();
    const qty = within(dialog).getByRole('spinbutton', { name: 'Item 1 quantity' });
    await user.clear(qty);
    await user.type(qty, '99');
    await user.click(within(dialog).getByRole('button', { name: 'Save challan' }));
    expect(await within(dialog).findByText(/Insufficient quantity for Prop 3m/)).toBeVisible();
    expect(screen.getByRole('dialog', { name: 'Edit challan R-2026-27-0003' })).toBeVisible();
  });

  it('adds up the quantities in the edit form as they change', async () => {
    useApi();
    const { user } = renderPage();
    const dialog = await openEdit(user);
    expect(within(dialog).getByRole('status', { name: 'Items total' })).toHaveTextContent(
      'Total 15'
    );
    expect(within(dialog).getByRole('status', { name: 'Loss total' })).toHaveTextContent('Total 3');
    const qty = within(dialog).getByRole('spinbutton', { name: 'Item 2 quantity' });
    await user.clear(qty);
    await user.type(qty, '20');
    expect(within(dialog).getByRole('status', { name: 'Items total' })).toHaveTextContent(
      'Total 30'
    );
  });

  it('can remove items but never the last one', async () => {
    useApi(makeChallan({ items: [{ itemId: 'i1', itemName: 'Ladder 1.5m', quantity: 10 }] }));
    const { user } = renderPage();
    const dialog = await openEdit(user);
    expect(within(dialog).getByRole('button', { name: 'Remove item 1' })).toBeDisabled();
    await user.click(within(dialog).getByRole('button', { name: 'Add loss item' }));
    expect(
      within(dialog).getAllByRole('spinbutton', { name: /Loss item \d quantity/ })
    ).toHaveLength(3);
  });

  it('shows the empty states when there are no items or loss lines', async () => {
    useApi(makeChallan({ items: [], damagedItems: [] }));
    renderPage();
    expect(await screen.findAllByText('No items in this challan')).not.toHaveLength(0);
    expect(screen.getAllByText('No loss items recorded').length).toBeGreaterThan(0);
  });

  it('renders loss items on returns with type, rate and amount', async () => {
    useApi();
    renderPage();
    const table = await screen.findByRole('table', { name: 'Loss items' });
    const damaged = within(table).getByRole('row', { name: /Ladder 1.5m/ });
    expect(within(damaged).getByText('Damaged')).toBeInTheDocument();
    expect(within(damaged).getByText('₹150')).toHaveClass('mono');
    expect(within(damaged).getByText('₹300')).toBeInTheDocument();
    expect(within(damaged).getByText('Bent rung')).toBeInTheDocument();
    const repair = within(table).getByRole('row', { name: /Prop 3m/ });
    expect(within(repair).getByText('Need repair')).toBeInTheDocument();
    // 2 + 1 pieces; ₹300 + ₹1,250.50
    const card = screen.getByRole('heading', { name: /^Loss items/ }).closest('section')!;
    expect(within(card).getByText('Total', { exact: false })).toHaveTextContent(
      'Total 3 · ₹1,550.50'
    );
  });

  it('does not show loss items on delivery challans', async () => {
    useApi(makeChallan({ type: 'delivery', damagedItems: undefined }));
    renderPage();
    await screen.findByRole('table', { name: 'Items' });
    expect(screen.queryByRole('heading', { name: 'Loss items' })).not.toBeInTheDocument();
  });

  it('locks a cancelled challan', async () => {
    useApi(makeChallan({ status: 'cancelled' }));
    renderPage();
    expect(await screen.findByText('Locked')).toHaveAttribute(
      'title',
      "Cancelled challans can't change"
    );
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
  });

  it('loads the change history for the challan', async () => {
    useApi();
    let historyUrl = '';
    server.use(
      http.get(apiUrl('/businesses/biz-1/audit-logs/challan/c1'), ({ request }) => {
        historyUrl = request.url;
        return paged([]);
      })
    );
    const { user } = renderPage();
    await openTab(user, /History/);
    await waitFor(() => expect(historyUrl).toContain('/audit-logs/challan/c1'));
  });

  describe('closed financial year', () => {
    const MESSAGE =
      "FY 2025-26 is closed for this site. Anything dated on or before 31 Mar 2026 can't be changed.";

    function closedThrough(seen: URLSearchParams[] = []) {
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

    it('locks every change on a challan dated 31 Mar of the closed year', async () => {
      useApi(makeChallan({ date: '2026-03-31T00:00:00.000Z' }));
      const seen = closedThrough();
      renderPage();

      expect(await screen.findByText(MESSAGE)).toBeInTheDocument();
      expect(seen[0].get('partyId')).toBe('p1');
      expect(seen[0].get('agreementId')).toBe('AG-001');
      expect(screen.getByRole('button', { name: 'Confirm' })).toHaveAttribute(
        'aria-disabled',
        'true'
      );
      expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
      expect(screen.getByText('Locked')).toHaveAttribute(
        'title',
        'The year is closed for this site'
      );
    });

    it('disables Cancel on a confirmed challan in a closed year', async () => {
      useApi(makeChallan({ status: 'confirmed', date: '2026-03-31T00:00:00.000Z' }));
      closedThrough();
      const { user } = renderPage();
      expect(await screen.findByText(MESSAGE)).toBeInTheDocument();
      await openMore(user);
      expect(screen.getByRole('menuitem', { name: /Cancel challan/ })).toHaveAttribute(
        'aria-disabled',
        'true'
      );
    });

    it('leaves a challan dated 1 Apr editable', async () => {
      useApi(makeChallan({ date: '2026-04-01T00:00:00.000Z' }));
      const seen = closedThrough();
      renderPage();

      await waitFor(() => expect(seen).toHaveLength(1));
      expect(await screen.findByRole('button', { name: 'Edit' })).toBeVisible();
      expect(screen.queryByText(MESSAGE)).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Confirm' })).not.toHaveAttribute(
        'aria-disabled',
        'true'
      );
    });
  });
});

describe('ChallanDetailPage other charge', () => {
  it('shows the other charge with its note', async () => {
    useApi(makeChallan({ otherCharge: 500, otherChargeNote: 'Labour' }));
    renderPage();
    const transport = (await screen.findByRole('heading', { name: 'Transport' })).closest(
      'section'
    )!;
    expect(within(transport).getByText('Other charges')).toBeVisible();
    expect(within(transport).getByText('₹500 · Labour')).toHaveClass('mono');
  });

  it('picks a transporter from the list, with the vehicle', async () => {
    useApi();
    server.use(
      http.get(apiUrl('/businesses/:businessId/employees/transporters'), () =>
        ok([{ _id: 't1', name: 'Subash Chand', details: { vehicleNumber: 'HR55AB1234' } }])
      )
    );
    const bodies = capture('put', BASE);
    const { user } = renderPage();
    const dialog = await openEdit(user);
    await user.click(within(dialog).getByText('Transport and notes'));
    await user.selectOptions(
      await within(dialog).findByLabelText('Pick transporter'),
      'Subash Chand · HR55AB1234'
    );
    await user.click(within(dialog).getByRole('button', { name: 'Save challan' }));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toMatchObject({
      transporterName: 'Subash Chand',
      vehicleNumber: 'HR55AB1234',
    });
  });

  it('edits the other charge and needs a note', async () => {
    useApi();
    const bodies = capture('put', BASE);
    const { user } = renderPage();
    const dialog = await openEdit(user);
    await user.click(within(dialog).getByText('Transport and notes'));
    await user.type(within(dialog).getByLabelText(/^Other charges/), '300');
    await user.click(within(dialog).getByRole('button', { name: 'Save challan' }));
    expect(await within(dialog).findByText('Add a note for the other charge')).toBeVisible();
    await user.type(within(dialog).getByLabelText(/^Charge note/), 'Cleaning');
    await user.click(within(dialog).getByRole('button', { name: 'Save challan' }));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toMatchObject({ otherCharge: 300, otherChargeNote: 'Cleaning' });
  });
});

describe('ChallanDetailPage by role', () => {
  it('shows the yard no rate, charge or agreement, and no Delete', async () => {
    actAs('staff');
    useApi();
    const { user } = renderPage();
    expect(await screen.findByRole('button', { name: 'Confirm' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument();
    expect(screen.getAllByText('Bent rung')).not.toHaveLength(0);
    expect(screen.queryByText(/₹/)).not.toBeInTheDocument();
    expect(screen.queryByText('Cartage charge')).not.toBeInTheDocument();
    expect(screen.queryByText('Agreement')).not.toBeInTheDocument();
    await openMore(user);
    expect(screen.queryByRole('menuitem', { name: /delete/i })).not.toBeInTheDocument();
  });

  it('gives the CA the PDF and nothing to change', async () => {
    actAs('viewer');
    useApi();
    renderPage();
    expect(await screen.findByRole('button', { name: /download/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Confirm' })).not.toBeInTheDocument();
  });
});
