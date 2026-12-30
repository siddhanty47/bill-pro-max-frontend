import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { Route, Routes, useLocation } from 'react-router-dom';
import { PurchasesPage } from './PurchasesPage';
import { PurchaseDetailPage } from './PurchaseDetailPage';
import { renderWithProviders, signedIn } from '../test/render';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';
import * as download from '../utils/download';
import type { Purchase } from '../types';

const BASE = '/businesses/biz-1';
const purchase = (over: Partial<Purchase> = {}): Purchase => ({
  _id: 'pu1',
  businessId: 'biz-1',
  supplierPartyId: 's1',
  supplierName: 'Azad Steel',
  date: '2020-04-17T00:00:00.000Z',
  fy: '2026-27',
  items: [
    { itemId: 'i1', itemName: 'Base jack', quantity: 200, costPerUnit: 231, totalCost: 46200 },
    { itemId: 'i2', itemName: 'U jack', quantity: 100, costPerUnit: 247, totalCost: 24700 },
  ],
  otherCharges: 0,
  gstRate: 18,
  taxMode: 'intra',
  cgst: 6381,
  sgst: 6381,
  igst: 0,
  roundOff: 0,
  totalCost: 83662,
  addToStock: true,
  invoiceNumber: '001',
  createdAt: '2026-04-17T00:00:00.000Z',
  updatedAt: '2026-04-17T00:00:00.000Z',
  ...over,
});
const second = purchase({
  _id: 'pu2',
  invoiceNumber: undefined,
  supplierName: 'Hind',
  items: [{ itemId: 'i1', itemName: 'Pipe', quantity: 1, costPerUnit: 10, totalCost: 10 }],
  totalCost: 10,
});

let queries: URLSearchParams[] = [];
function useApi({ role = 'owner', rows = [purchase(), second] } = {}) {
  queries = [];
  const user = { id: 'u1', name: 'Asha' };
  server.use(
    http.get(apiUrl('/businesses'), () => ok([{ _id: 'biz-1', name: 'Shiv', stateCode: '09' }])),
    http.get(apiUrl(`${BASE}/members`), () => ok([{ _id: 'm1', userId: 'u1', role }])),
    http.get(apiUrl(`${BASE}/parties`), () =>
      ok([
        {
          _id: 's1',
          code: 'AZAD',
          name: 'Azad Steel',
          roles: ['supplier'],
          contact: {},
          sites: [],
        },
        { _id: 'c1', code: 'CLI', name: 'A Client', roles: ['client'], contact: {}, sites: [] },
      ])
    ),
    http.get(apiUrl(`${BASE}/inventory`), () =>
      ok([{ _id: 'i1', code: 'JACK', name: 'Base jack', quantityHistory: [] }])
    ),
    http.get(apiUrl(`${BASE}/purchases`), ({ request }) => {
      queries.push(new URL(request.url).searchParams);
      return HttpResponse.json({
        success: true,
        data: rows,
        pagination: { page: 1, pageSize: 20, total: rows.length ? 42 : 0 },
        totalCost: rows.length ? 935463 : 0,
      });
    }),
    http.get(apiUrl(`${BASE}/purchases/pu1`), () => ok(rows[0] ?? purchase())),
    http.get(apiUrl(`${BASE}/audit-logs/purchase/pu1`), () =>
      HttpResponse.json({
        success: true,
        data: [],
        pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 },
      })
    )
  );
  const state = signedIn();
  return { auth: { ...state.auth!, user } } as ReturnType<typeof signedIn>;
}

function Where() {
  return <div data-testid="where">{useLocation().pathname}</div>;
}
const renderAt = (route: string, preloadedState: ReturnType<typeof signedIn>) =>
  renderWithProviders(
    <>
      <Routes>
        <Route path="/purchases" element={<PurchasesPage />} />
        <Route path="/purchases/:purchaseId" element={<PurchaseDetailPage />} />
      </Routes>
      <Where />
    </>,
    { route, preloadedState }
  );
const where = () => screen.getByTestId('where').textContent;

afterEach(() => vi.restoreAllMocks());

describe('PurchasesPage', () => {
  it('lists purchases with the total of every match, a row opening the purchase', async () => {
    const { user } = renderAt('/purchases', useApi());
    const table = await screen.findByRole('table', { name: 'Purchases' });
    const [, first, next] = within(table).getAllByRole('row');
    for (const text of ['17 Apr 2020', '001', 'Azad Steel', 'Base jack + 1 more', '₹83,662']) {
      expect(within(first).getByText(text)).toBeInTheDocument();
    }
    expect(within(next).getByText('Pipe')).toBeInTheDocument();
    expect(within(next).getByText('—')).toBeInTheDocument();
    expect(screen.getByText('₹9,35,463')).toBeInTheDocument();
    await user.click(within(first).getByText('Azad Steel'));
    expect(where()).toBe('/purchases/pu1');
  });

  it('phone list: every row has its own date block', async () => {
    renderAt('/purchases', useApi());
    const list = await screen.findByRole('list', { name: 'Purchases' });
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    items.forEach(item => expect(within(item).getByText('17 Apr 2020')).toBeInTheDocument());
  });

  it('filters on the server', async () => {
    const { user } = renderAt('/purchases', useApi());
    await screen.findByRole('table', { name: 'Purchases' });
    const supplier = screen.getByLabelText('Supplier');
    await within(supplier).findByRole('option', { name: 'Azad Steel' });
    expect(within(supplier).queryByRole('option', { name: 'A Client' })).toBeNull();
    await user.selectOptions(supplier, 's1');
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-04-01' } });
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-04-30' } });
    await user.type(screen.getByLabelText('Search purchases'), '00');
    await waitFor(() =>
      expect(Object.fromEntries(queries.at(-1)!)).toEqual({
        page: '1',
        pageSize: '25',
        supplierPartyId: 's1',
        from: '2026-04-01',
        to: '2026-04-30',
        search: '00',
      })
    );
  });

  it('sorts on the server; phone rows show their date once in any order', async () => {
    const { user } = renderAt('/purchases', useApi());
    await screen.findAllByText('Azad Steel');
    const row = () =>
      within(screen.getByRole('list', { name: 'Purchases' }))
        .getByText('Hind')
        .closest('li')!;
    expect(within(row()).getByText('17 Apr 2020')).toBeInTheDocument();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Sort' }), 'Supplier A to Z');
    await waitFor(() => expect(queries.at(-1)!.get('sortBy')).toBe('supplierName'));
    expect(queries.at(-1)!.get('sortOrder')).toBe('asc');
    expect(within(row()).getByText('17 Apr 2020')).toBeInTheDocument();
    expect(row().textContent!.match(/17 Apr 2020/g)).toHaveLength(1);
  });

  it('exports the selected rows', async () => {
    const spy = vi.spyOn(download, 'saveBlob').mockImplementation(() => undefined);
    const { user } = renderAt('/purchases', useApi());
    const table = within(await screen.findByRole('table', { name: 'Purchases' }));
    await user.click(await table.findByLabelText('Select purchase of ₹83,662 on 17 Apr 2020'));
    await user.click(screen.getByRole('button', { name: /Export/ }));
    const csv = await spy.mock.calls[0][0].text();
    expect(csv).toContain('001,Azad Steel,Base jack × 200; U jack × 100,300,6381,6381,0,83662');
  });

  it('adds a purchase from the phone "+" link, then shows the server’s refusal', async () => {
    const state = useApi();
    let body: unknown;
    let refuse = true;
    server.use(
      http.post(apiUrl(`${BASE}/purchases`), async ({ request }) => {
        body = await request.json();
        if (!refuse) return ok(purchase());
        return HttpResponse.json(
          { success: false, error: { code: 'PURCHASE_DUPLICATE', message: 'Already entered' } },
          { status: 409 }
        );
      })
    );
    const { user } = renderAt('/purchases?new=purchase', state);
    const dialog = within(await screen.findByRole('dialog', { name: 'Add purchase' }));
    await user.type(await dialog.findByRole('combobox', { name: /supplier/i }), 'Azad');
    const list = within(await screen.findByRole('listbox'));
    await user.click(list.getByRole('option', { name: /Azad Steel/ }));
    await user.type(dialog.getByRole('combobox', { name: 'Item 1' }), 'Base');
    await user.click(await screen.findByRole('option', { name: /Base jack/ }));
    fireEvent.change(dialog.getByLabelText('Item 1 rate'), { target: { value: '5' } });
    await user.click(dialog.getByRole('button', { name: 'Save purchase' }));
    expect(await dialog.findByText('Already entered')).toBeInTheDocument();
    expect(body).toMatchObject({
      supplierPartyId: 's1',
      items: [{ itemId: 'i1', quantity: 1, costPerUnit: 5 }],
    });
    refuse = false;
    await user.click(dialog.getByRole('button', { name: 'Save purchase' }));
    expect(await screen.findByText('Purchase saved')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('is empty at first, and read only for a viewer', async () => {
    renderAt('/purchases', useApi({ role: 'viewer', rows: [] }));
    expect(await screen.findByText('No purchases yet')).toBeInTheDocument();
    await new Promise(r => setTimeout(r, 50));
    expect(screen.queryByRole('button', { name: /Add purchase/ })).not.toBeInTheDocument();
  });

  it('says when no purchase matches the filters', async () => {
    renderAt('/purchases', useApi({ rows: [] }));
    await screen.findByText('No purchases yet');
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-04-01' } });
    expect(await screen.findByText('No purchases match these filters')).toBeInTheDocument();
  });
});

describe('PurchaseDetailPage', () => {
  it('shows the bill as it was entered', async () => {
    renderAt('/purchases/pu1', useApi({ rows: [purchase({ otherCharges: 100, notes: 'Late' })] }));
    expect(await screen.findByRole('heading', { name: 'Purchase 001' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Azad Steel' })).toHaveAttribute('href', '/parties/s1');
    const table = within(screen.getByRole('table', { name: 'Items' }));
    expect(table.getByRole('link', { name: 'Base jack' })).toHaveAttribute('href', '/inventory/i1');
    const lines = table
      .getAllByRole('row')
      .slice(3)
      .map(r => r.textContent);
    expect(lines).toEqual(['Other charges₹100', 'CGST 9%₹6,381', 'SGST 9%₹6,381', 'Total₹83,662']);
    expect(screen.getByText('Added to stock')).toBeInTheDocument();
    expect(screen.getByText('Late')).toBeInTheDocument();
  });

  it('shows IGST, and says when stock was not added', async () => {
    const rows = [purchase({ taxMode: 'inter', igst: 12762, cgst: 0, sgst: 0, addToStock: false })];
    renderAt('/purchases/pu1', useApi({ rows }));
    expect(await screen.findByText('IGST 18%')).toBeInTheDocument();
    expect(screen.getByText('Not added to stock')).toBeInTheDocument();
  });

  it('edits, sending the change', async () => {
    const state = useApi();
    let body: Record<string, unknown> = {};
    server.use(
      http.patch(apiUrl(`${BASE}/purchases/pu1`), async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>;
        return ok(purchase());
      })
    );
    const { user } = renderAt('/purchases/pu1', state);
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Edit purchase' }));
    fireEvent.change(await dialog.findByLabelText('Bill no.'), { target: { value: '002' } });
    await user.click(dialog.getByRole('button', { name: 'Save purchase' }));
    expect(await screen.findByText('Purchase saved')).toBeInTheDocument();
    expect(body).toMatchObject({ invoiceNumber: '002', gstRate: 18 });
    expect(body).not.toHaveProperty('paidNow');
  });

  it('deletes after saying what happens, and shows a refusal', async () => {
    const state = useApi();
    let refuse = true;
    const message = 'Only 20 of Base jack are in the yard, so 200 cannot be taken back';
    server.use(
      http.delete(apiUrl(`${BASE}/purchases/pu1`), () =>
        refuse
          ? HttpResponse.json({ success: false, error: { message } }, { status: 400 })
          : ok(null)
      )
    );
    const { user } = renderAt('/purchases/pu1', state);
    const remove = async () => {
      await user.click(await screen.findByRole('button', { name: /More/ }));
      await user.click(await screen.findByRole('menuitem', { name: 'Delete purchase' }));
      const dialog = within(await screen.findByRole('dialog'));
      expect(
        dialog.getByText('The pieces are taken out of stock. Payments to this supplier stay.')
      ).toBeInTheDocument();
      await user.click(dialog.getByRole('button', { name: 'Delete purchase' }));
    };
    await remove();
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(where()).toBe('/purchases/pu1');
    refuse = false;
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await remove();
    await waitFor(() => expect(where()).toBe('/purchases'));
  });

  it('is read only for a viewer, with history', async () => {
    const { user } = renderAt('/purchases/pu1', useApi({ role: 'viewer' }));
    await user.click(await screen.findByRole('tab', { name: 'History' }));
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
  });
});
