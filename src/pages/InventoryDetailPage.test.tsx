import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { Route, Routes } from 'react-router-dom';
import { InventoryDetailPage } from './InventoryDetailPage';
import { renderWithProviders, signedIn } from '../test/render';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';
import type { Inventory, StockTimelineRow } from '../types';

const BASE = '/businesses/biz-1/inventory/i1';

const makeItem = (over: Partial<Inventory> = {}): Inventory =>
  ({
    _id: 'i1',
    businessId: 'biz-1',
    code: 'SC-01',
    name: 'Cuplock vertical',
    category: 'Scaffolding',
    totalQuantity: 100,
    unit: 'pcs',
    description: 'Standard 2m vertical',
    defaultRatePerDay: 1250,
    damageRate: 150,
    costPrice: 900,
    isActive: true,
    createdAt: '2025-11-01T08:00:00.000Z',
    updatedAt: '2025-11-02T08:00:00.000Z',
    purchaseInfo: {
      supplierName: 'Shree Steel',
      costPerUnit: 850.5,
      date: '2025-10-20T00:00:00.000Z',
      paymentStatus: 'partial',
    },
    quantityHistory: [
      { _id: 't1', type: 'purchase', quantity: 100, date: '2025-10-20T00:00:00.000Z' },
      {
        _id: 't2',
        type: 'challan_delivery',
        quantity: 30,
        date: '2025-11-05T00:00:00.000Z',
        note: 'Site A',
      },
      { _id: 't3', type: 'scraped', quantity: 2, date: '2025-11-08T00:00:00.000Z' },
    ],
    ...over,
  }) as unknown as Inventory;

function useApi(item: Inventory = makeItem(), opening: Record<string, number> = { i1: 5 }) {
  server.use(
    http.get(apiUrl('/businesses'), () => ok([])),
    http.get(apiUrl(BASE), () => ok(item)),
    http.get(apiUrl('/businesses/biz-1/inventory/opening-balances'), () => ok(opening)),
    http.get(apiUrl('/businesses/biz-1/inventory/categories'), () => ok(['Scaffolding', 'Planks']))
  );
}

/** Captures bodies sent with `method` to `path`. */
function capture(method: 'patch' | 'post', path: string, status = 200) {
  const bodies: unknown[] = [];
  server.use(
    http[method](apiUrl(path), async ({ request }) => {
      bodies.push(await request.json());
      if (status !== 200) {
        return HttpResponse.json(
          { success: false, error: { message: 'Cannot reduce below rented' } },
          { status }
        );
      }
      return ok(makeItem());
    })
  );
  return bodies;
}

function renderPage() {
  return renderWithProviders(
    <Routes>
      <Route path="/inventory/:itemId" element={<InventoryDetailPage />} />
      <Route path="*" element={<div>elsewhere</div>} />
    </Routes>,
    { preloadedState: signedIn(), route: '/inventory/i1' }
  );
}

async function openTab(user: ReturnType<typeof renderPage>['user'], name: RegExp) {
  await user.click(await screen.findByRole('tab', { name }));
}

const section = (name: string) => screen.getByRole('heading', { name }).closest('section')!;
const rowValue = (root: HTMLElement, label: string) =>
  within(root).getByText(label, { selector: 'dt' }).parentElement!.querySelector('dd')!;

afterEach(() => vi.restoreAllMocks());

describe('InventoryDetailPage', () => {
  it('shows a spinner while loading', () => {
    useApi();
    renderPage();
    expect(screen.getByText('Loading item…')).toBeInTheDocument();
  });

  it('shows the error with a retry', async () => {
    useApi();
    server.use(
      http.get(apiUrl(BASE), () =>
        HttpResponse.json({ success: false, error: { message: 'Item not found' } }, { status: 404 })
      )
    );
    renderPage();
    expect(await screen.findByText(/Item not found/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Try again|Retry/ })).toBeInTheDocument();
  });

  it('renders the header, status once and tabs with counts', async () => {
    useApi();
    renderPage();
    expect(
      await screen.findByRole('heading', { name: 'Cuplock vertical', level: 1 })
    ).toBeVisible();
    expect(screen.queryByText('SC-01', { selector: 'p .mono' })).not.toBeInTheDocument();
    expect(screen.getAllByText('Active')).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Back to Inventory' })).toHaveAttribute(
      'href',
      '/inventory'
    );
    expect(screen.getAllByRole('tab').map(t => t.textContent)).toEqual([
      'Overview',
      'Quantity timeline 3',
      'History',
    ]);
  });

  it('shows an inactive item with a single chip', async () => {
    useApi(makeItem({ isActive: false }));
    renderPage();
    await screen.findByRole('heading', { name: 'Cuplock vertical', level: 1 });
    expect(screen.getAllByText('Inactive')).toHaveLength(1);
  });

  it('shows stock in the summary with the list page numbers, mono counts and plain units', async () => {
    useApi();
    renderPage();
    await screen.findByRole('heading', { name: 'Cuplock vertical', level: 1 });
    const strip = screen.getByLabelText('Cuplock vertical summary');
    // rented = 30 delivered + 5 opening stock; available = 100 − 35, so they add up to the total
    expect(rowValue(strip, 'Total')).toHaveTextContent('100 pcs');
    await waitFor(() => expect(rowValue(strip, 'Rented out')).toHaveTextContent('35 pcs'));
    expect(rowValue(strip, 'Available')).toHaveTextContent('65 pcs');
    expect(within(rowValue(strip, 'Rented out')).getByText('35')).toHaveClass('mono');
    expect(within(rowValue(strip, 'Rented out')).queryByText('pcs')).not.toHaveClass('mono');
    expect(rowValue(strip, 'Daily rate')).toHaveTextContent('₹1,250');
    expect(
      within(section('Stock')).getByRole('img', {
        name: 'Available 65 of 100, Rented out 35 of 100',
      })
    ).toBeInTheDocument();
    expect(within(section('Stock')).getByText('35%')).toHaveClass('mono');
    expect(section('Stock')).toHaveTextContent('35% rented');
  });

  it('shows a dash, not a wrong count, when the pieces out could not load', async () => {
    useApi(makeItem({ totalQuantity: 20 }));
    server.use(
      http.get(
        apiUrl('/businesses/biz-1/inventory/opening-balances'),
        () => new HttpResponse(null, { status: 500 })
      )
    );
    renderPage();
    await screen.findByRole('heading', { name: 'Cuplock vertical', level: 1 });
    const strip = screen.getByLabelText('Cuplock vertical summary');
    await waitFor(() => expect(rowValue(strip, 'Available')).toHaveTextContent('—'));
    expect(rowValue(strip, 'Rented out')).toHaveTextContent('—');
    expect(rowValue(strip, 'Total')).toHaveTextContent('20 pcs');
    expect(screen.queryByText('Below zero in the yard')).not.toBeInTheDocument();
  });

  it('shows a yard below zero and says what to do about it', async () => {
    useApi(makeItem({ totalQuantity: 20 }));
    renderPage();
    expect(await screen.findByText('Below zero in the yard')).toBeInTheDocument();
    expect(screen.getByText(/Add the missing purchase/)).toBeInTheDocument();
    const strip = document.querySelector('dl') as HTMLElement;
    expect(rowValue(strip, 'Available')).toHaveTextContent('-15 pcs');
  });

  it('shows details and record info read only, with no inline editing', async () => {
    useApi();
    renderPage();
    const details = await waitFor(() => section('Details'));
    expect(within(details).getByText('SC-01')).toHaveClass('mono');
    expect(rowValue(details, 'Category')).toHaveTextContent('Scaffolding');
    expect(rowValue(details, 'Unit')).toHaveTextContent('Pieces');
    expect(rowValue(details, 'Damage charge')).toHaveTextContent('₹150');
    expect(rowValue(details, 'Cost price')).toHaveTextContent('₹900');
    expect(within(details).queryByRole('button')).not.toBeInTheDocument();
    const info = section('Record info');
    expect(within(info).getByText('1 Nov 2025')).toBeInTheDocument();
    expect(within(info).getByText('2 Nov 2025')).toBeInTheDocument();
  });

  it("shows the item's own HSN, or the business default marked as such", async () => {
    useApi(makeItem({ hsnCode: '73084000' }));
    const own = renderPage();
    expect(rowValue(await waitFor(() => section('Details')), 'HSN code').textContent).toBe(
      '73084000'
    );
    own.unmount();

    useApi();
    server.use(
      http.get(apiUrl('/businesses'), () =>
        ok([{ _id: 'biz-1', name: 'Acme', settings: { defaultHsnCode: '4412' } }])
      )
    );
    renderPage();
    const details = await waitFor(() => section('Details'));
    await waitFor(() => expect(rowValue(details, 'HSN code')).toHaveTextContent('4412 (default)'));
  });

  it('shows a zero rate as a real value and unset rates as not added', async () => {
    useApi(makeItem({ defaultRatePerDay: undefined, damageRate: 0, costPrice: undefined }));
    renderPage();
    const details = await waitFor(() => section('Details'));
    expect(within(details).getAllByText('Not added')).toHaveLength(2);
    expect(rowValue(details, 'Damage charge')).toHaveTextContent('₹0');
  });

  it('shows purchase information when present', async () => {
    useApi();
    renderPage();
    const purchase = await waitFor(() => section('Purchase information'));
    expect(within(purchase).getByText('Shree Steel')).toBeInTheDocument();
    expect(within(purchase).getByText('₹850.50')).toHaveClass('mono');
    expect(within(purchase).getByText('20 Oct 2025')).toBeInTheDocument();
    expect(within(purchase).getByText('Partial')).toBeInTheDocument();
  });

  it('hides purchase information when absent', async () => {
    useApi(makeItem({ purchaseInfo: undefined }));
    renderPage();
    await screen.findByRole('heading', { name: 'Cuplock vertical', level: 1 });
    expect(screen.queryByRole('heading', { name: 'Purchase information' })).not.toBeInTheDocument();
  });

  it('header actions: Adjust stock, Edit, then More', async () => {
    useApi();
    renderPage();
    const header = await screen.findByRole('banner');
    await within(header).findByRole('button', { name: 'Adjust stock' });
    expect(
      within(header)
        .getAllByRole('button')
        .map(b => b.getAttribute('aria-label') ?? b.textContent)
    ).toEqual(['Adjust stock', 'Edit', 'More actions']);
  });

  it('Edit opens the form in a dialog and saves only the changed fields', async () => {
    useApi();
    const bodies = capture('patch', BASE);
    const { user } = renderPage();
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit item' });
    expect(within(dialog).queryByLabelText(/Total quantity/)).not.toBeInTheDocument();
    const rate = within(dialog).getByLabelText(/Daily rate/);
    await user.clear(rate);
    await user.type(rate, '1500');
    await user.click(within(dialog).getByRole('button', { name: 'Save item' }));
    await waitFor(() => expect(bodies).toEqual([{ defaultRatePerDay: 1500 }]));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('Item saved')).toBeInTheDocument();
  });

  it('clearing the HSN saves it as blank, and only then', async () => {
    useApi(makeItem({ hsnCode: '7308' }));
    const bodies = capture('patch', BASE);
    const { user } = renderPage();
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit item' });
    await user.clear(within(dialog).getByLabelText(/HSN code/));
    await user.click(within(dialog).getByRole('button', { name: 'Save item' }));
    await waitFor(() => expect(bodies).toEqual([{ hsnCode: '' }]));
  });

  it('closing a changed edit asks before discarding', async () => {
    useApi();
    const bodies = capture('patch', BASE);
    const { user } = renderPage();
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit item' });
    await user.type(within(dialog).getByLabelText(/Item name/), ' x');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(within(dialog).getByText('Discard changes?')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Discard' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(bodies).toEqual([]);
  });

  async function openAdjust(user: ReturnType<typeof renderPage>['user']) {
    await user.click(await screen.findByRole('button', { name: 'Adjust stock' }));
    return screen.findByRole('form', { name: 'Adjust stock' });
  }

  it('adjusts stock with the exact payload, closes and confirms', async () => {
    useApi();
    const bodies = capture('post', `${BASE}/adjust-quantity`);
    const { user } = renderPage();
    const form = await openAdjust(user);

    await user.selectOptions(within(form).getByLabelText(/Type/), 'sold');
    await user.type(within(form).getByLabelText(/Quantity/), '5');
    fireEvent.change(within(form).getByLabelText(/Date/), { target: { value: '2025-11-10' } });
    await user.type(within(form).getByLabelText(/Note/), 'batch #12');
    await user.click(screen.getByRole('button', { name: 'Update stock' }));

    await waitFor(() =>
      expect(bodies).toEqual([{ type: 'sold', quantity: 5, date: '2025-11-10', note: 'batch #12' }])
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('Stock updated')).toBeInTheDocument();
  });

  it('omits an empty note from the payload', async () => {
    useApi();
    const bodies = capture('post', `${BASE}/adjust-quantity`);
    const { user } = renderPage();
    const form = await openAdjust(user);
    await user.type(within(form).getByLabelText(/Quantity/), '7');
    fireEvent.change(within(form).getByLabelText(/Date/), { target: { value: '2025-11-10' } });
    await user.click(screen.getByRole('button', { name: 'Update stock' }));
    await waitFor(() =>
      expect(bodies).toEqual([{ type: 'purchase', quantity: 7, date: '2025-11-10' }])
    );
  });

  it('validates quantity and date before sending', async () => {
    useApi();
    const bodies = capture('post', `${BASE}/adjust-quantity`);
    const { user } = renderPage();
    const form = await openAdjust(user);

    fireEvent.submit(form);
    expect(await screen.findByText('Quantity must be at least 1')).toBeInTheDocument();

    fireEvent.change(within(form).getByLabelText(/Quantity/), { target: { value: '3' } });
    fireEvent.change(within(form).getByLabelText(/Date/), { target: { value: '' } });
    fireEvent.blur(within(form).getByLabelText(/Date/));
    fireEvent.submit(form);
    expect(await screen.findByText('Date is required')).toBeInTheDocument();
    expect(bodies).toEqual([]);
  });

  it('shows the server error from an adjustment in the dialog', async () => {
    useApi();
    capture('post', `${BASE}/adjust-quantity`, 400);
    const { user } = renderPage();
    const form = await openAdjust(user);
    await user.type(within(form).getByLabelText(/Quantity/), '5');
    await user.click(screen.getByRole('button', { name: 'Update stock' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reduce below rented');
    expect(screen.getByRole('dialog', { name: 'Adjust stock' })).toBeInTheDocument();
  });

  it('cannot delete while pieces are out, opening stock included, and says why', async () => {
    useApi(makeItem({ quantityHistory: [] }), { i1: 5 });
    const { user } = renderPage();
    await waitFor(() => expect(screen.getAllByText('95').length).toBeGreaterThan(0));
    await user.click(screen.getByRole('button', { name: 'More actions' }));
    const remove = screen.getByRole('menuitem', { name: /^Delete/ });
    expect(remove).toHaveAttribute('aria-disabled', 'true');
    expect(remove).toHaveAttribute('title', 'Items are currently rented');
    await user.click(remove);
    expect(screen.queryByRole('dialog', { name: 'Delete item?' })).not.toBeInTheDocument();
  });

  it('cannot delete when the pieces out could not load', async () => {
    useApi(makeItem({ quantityHistory: [] }));
    server.use(
      http.get(
        apiUrl('/businesses/biz-1/inventory/opening-balances'),
        () => new HttpResponse(null, { status: 500 })
      )
    );
    const { user } = renderPage();
    await user.click(await screen.findByRole('button', { name: 'More actions' }));
    const remove = screen.getByRole('menuitem', { name: /^Delete/ });
    await waitFor(() => expect(remove).toHaveAttribute('title', "Couldn't check the stock"));
    expect(remove).toHaveAttribute('aria-disabled', 'true');
  });

  it('deletes after confirming, then goes back to the list', async () => {
    useApi(makeItem({ quantityHistory: [] }), {});
    let deleted = false;
    server.use(
      http.delete(apiUrl(BASE), () => {
        deleted = true;
        return ok(null);
      })
    );
    const { user } = renderPage();
    await user.click(await screen.findByRole('button', { name: 'More actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
    const confirm = await screen.findByRole('dialog', { name: 'Delete item?' });
    await user.click(within(confirm).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(deleted).toBe(true));
    expect(await screen.findByText('elsewhere')).toBeInTheDocument();
  });

  const TIMELINE = apiUrl('/businesses/biz-1/inventory/i1/timeline');
  const timelineRows: StockTimelineRow[] = [
    {
      index: 2,
      date: '2025-11-08T00:00:00.000Z',
      type: 'scraped',
      quantity: 2,
      yardDelta: -2,
      inYard: 73,
      note: 'Rusty',
    },
    {
      index: 1,
      date: '2025-11-05T00:00:00.000Z',
      type: 'challan_delivery',
      quantity: 30,
      yardDelta: -30,
      inYard: 75,
      note: 'Challan D-2025-26-0007 confirmed',
      challan: { _id: 'c1', challanNumber: 'D-2025-26-0007', type: 'delivery' },
      party: { _id: 'p1', name: 'Mehta Builders' },
      siteCode: 'S1',
    },
    {
      index: 0,
      date: '2025-10-20T00:00:00.000Z',
      type: 'purchase',
      quantity: 100,
      yardDelta: 100,
      inYard: 105,
    },
  ];

  it('links a purchase row to the purchase', async () => {
    useApi();
    const row = { date: '2025-10-20T00:00:00.000Z', type: 'purchase' as const, quantity: 5 };
    const rows: StockTimelineRow[] = [
      {
        ...row,
        index: 0,
        yardDelta: 5,
        inYard: 15,
        purchase: { _id: 'pu1', invoiceNumber: '001' },
      },
      { ...row, index: 1, yardDelta: 5, inYard: 10, purchase: { _id: 'pu2' } },
      { ...row, index: 2, yardDelta: 5, inYard: 5 },
    ];
    server.use(http.get(TIMELINE, () => ok(rows)));
    const { user } = renderPage();
    await openTab(user, /^Quantity timeline/);
    const table = await screen.findByRole('table', { name: 'Quantity timeline' });
    expect(within(table).getByRole('link', { name: '001' })).toHaveAttribute(
      'href',
      '/purchases/pu1'
    );
    expect(within(table).getByRole('link', { name: 'Purchase' })).toHaveAttribute(
      'href',
      '/purchases/pu2'
    );
    expect(within(table).getAllByRole('link')).toHaveLength(2);
  });

  it('lists movements newest first with party, site, challan, in or out and the yard balance', async () => {
    useApi();
    server.use(http.get(TIMELINE, () => ok(timelineRows)));
    const { user } = renderPage();
    await openTab(user, /^Quantity timeline/);

    const table = await screen.findByRole('table', { name: 'Quantity timeline' });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows.map(r => within(r).getAllByRole('cell')[0].textContent)).toEqual([
      '8 Nov 2025',
      '5 Nov 2025',
      '20 Oct 2025',
    ]);
    expect(within(rows[0]).getByText('Scraped')).toBeVisible();
    expect(within(rows[0]).getByText('Rusty')).toBeVisible();

    const delivery = rows[1];
    expect(within(delivery).getByText('Delivery')).toBeVisible();
    expect(within(delivery).getByRole('link', { name: 'Mehta Builders' })).toHaveAttribute(
      'href',
      '/parties/p1'
    );
    expect(within(delivery).getByText('S1')).toBeVisible();
    expect(within(delivery).getByRole('link', { name: 'D-2025-26-0007' })).toHaveAttribute(
      'href',
      '/challans/c1'
    );
    const out = within(delivery).getByText('-30');
    expect(out).toHaveClass('mono');
    expect(out.closest('td')).toHaveClass('tone-negative');
    expect(within(delivery).getByText('75')).toHaveClass('mono');

    const purchase = rows[2];
    expect(within(purchase).getByText('+100').closest('td')).toHaveClass('tone-positive');
    expect(within(purchase).getByText('105')).toBeVisible();
  });

  it('filters the movements by date', async () => {
    useApi();
    server.use(http.get(TIMELINE, () => ok(timelineRows)));
    const { user } = renderPage();
    await openTab(user, /^Quantity timeline/);
    const table = await screen.findByRole('table', { name: 'Quantity timeline' });

    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2025-11-01' } });
    expect(within(table).getAllByRole('row')).toHaveLength(3);
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2025-11-06' } });
    expect(within(table).getAllByRole('row')).toHaveLength(2);
    expect(within(table).getByText('D-2025-26-0007')).toBeVisible();

    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-01-01' } });
    expect(screen.getAllByText('No movements in these dates').length).toBeGreaterThan(0);
    await user.click(screen.getByRole('button', { name: 'Clear dates' }));
    expect(
      within(screen.getByRole('table', { name: 'Quantity timeline' })).getAllByRole('row')
    ).toHaveLength(4);
    expect(screen.queryByRole('button', { name: 'Clear dates' })).not.toBeInTheDocument();
  });

  it('labels each kind of movement', async () => {
    useApi();
    const kinds: Array<[StockTimelineRow['type'], string]> = [
      ['challan_return', 'Return'],
      ['challan_delivery_reversed', 'Delivery reversed'],
      ['challan_return_reversed', 'Return reversed'],
      ['challan_item_edit', 'Challan item edit'],
      ['challan_loss_edit', 'Challan loss edit'],
      ['damaged', 'Damaged'],
      ['short', 'Short'],
      ['sold', 'Sold'],
    ];
    server.use(
      http.get(TIMELINE, () =>
        ok(
          kinds.map(([type], index) => ({
            index,
            type,
            quantity: 1,
            yardDelta: 0,
            inYard: 10,
            date: `2025-11-0${index + 1}T00:00:00.000Z`,
          }))
        )
      )
    );
    const { user } = renderPage();
    await openTab(user, /^Quantity timeline/);
    const table = await screen.findByRole('table', { name: 'Quantity timeline' });
    for (const [, label] of kinds) expect(within(table).getByText(label)).toBeVisible();
    expect(within(table).getAllByText('0')[0]).toHaveClass('mono');
  });

  it('shows an empty timeline', async () => {
    useApi();
    server.use(http.get(TIMELINE, () => ok([])));
    const { user } = renderPage();
    await openTab(user, /^Quantity timeline/);
    expect(await screen.findByText('No stock movements yet')).toBeVisible();
  });

  it('shows the error with a retry when the timeline fails to load', async () => {
    useApi();
    server.use(
      http.get(TIMELINE, () =>
        HttpResponse.json({ success: false, message: 'Boom' }, { status: 500 })
      )
    );
    const { user } = renderPage();
    await openTab(user, /^Quantity timeline/);
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeVisible();
  });

  it('loads the change history for the item', async () => {
    useApi();
    let historyUrl = '';
    server.use(
      http.get(apiUrl('/businesses/biz-1/audit-logs/inventory/i1'), ({ request }) => {
        historyUrl = request.url;
        return ok([]);
      })
    );
    const { user } = renderPage();
    await openTab(user, /^History/);
    await waitFor(() => expect(historyUrl).toContain('/audit-logs/inventory/i1'));
  });

  it('the adjust date defaults to today in India, even just after midnight', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    // 01:30 IST on 1 Dec = 20:00 UTC on 30 Nov; the browser is in India
    vi.setSystemTime(new Date('2026-11-30T20:00:00.000Z'));
    const tz = process.env.TZ;
    process.env.TZ = 'Asia/Kolkata';
    try {
      useApi();
      const { user } = renderPage();
      const form = await openAdjust(user);
      expect(within(form).getByLabelText(/Date/)).toHaveValue('01/12/2026');
    } finally {
      process.env.TZ = tz;
      vi.useRealTimers();
    }
  });
});
