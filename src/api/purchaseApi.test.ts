import { describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';
import { setupStore } from '../store';
import { purchaseApi } from './purchaseApi';
import { paymentApi } from './paymentApi';
import type { CreatePurchaseInput } from '../types';

const base = '/businesses/b1/purchases';
const purchase = { _id: 'pu1', totalCost: 500 };

describe('purchaseApi', () => {
  it('asks for a page with its filters and keeps the total of every match', async () => {
    let query = '';
    server.use(
      http.get(apiUrl(base), ({ request }) => {
        query = new URL(request.url).search;
        return HttpResponse.json({
          success: true,
          data: [purchase],
          pagination: { page: 2, pageSize: 1, total: 3 },
          totalCost: 900,
        });
      })
    );
    const res = await setupStore().dispatch(
      purchaseApi.endpoints.getPurchasesPage.initiate({
        businessId: 'b1',
        page: 2,
        pageSize: 1,
        supplierPartyId: 'p1',
        from: '2026-04-01',
        search: undefined,
      })
    );
    expect(query).toBe('?page=2&pageSize=1&supplierPartyId=p1&from=2026-04-01');
    expect(res.data).toEqual({ rows: [purchase], page: 2, pageSize: 1, total: 3, totalCost: 900 });
  });

  it('saves, edits and deletes, refreshing the purchase and payments', async () => {
    const store = setupStore();
    const calls: string[] = [];
    let reads = 0;
    let payments = 0;
    server.use(
      http.get(apiUrl(`${base}/pu1`), () => {
        reads += 1;
        return ok(purchase);
      }),
      http.get(apiUrl('/businesses/b1/payments'), () => {
        payments += 1;
        return ok([]);
      }),
      http.post(apiUrl(base), () => (calls.push('post'), ok(purchase))),
      http.patch(apiUrl(`${base}/pu1`), () => (calls.push('patch'), ok(purchase))),
      http.delete(apiUrl(`${base}/pu1`), () => (calls.push('delete'), ok(null)))
    );
    const ids = { businessId: 'b1', purchaseId: 'pu1' };
    await store.dispatch(purchaseApi.endpoints.getPurchase.initiate(ids));
    await store.dispatch(paymentApi.endpoints.getPayments.initiate('b1'));
    const { createPurchase, updatePurchase, deletePurchase } = purchaseApi.endpoints;
    await store.dispatch(
      createPurchase.initiate({ businessId: 'b1', data: {} as CreatePurchaseInput })
    );
    await vi.waitFor(() => expect([reads, payments]).toEqual([2, 2]));
    await store.dispatch(updatePurchase.initiate({ ...ids, data: { notes: 'x' } }));
    await vi.waitFor(() => expect([reads, payments]).toEqual([3, 3]));
    await store.dispatch(deletePurchase.initiate(ids));
    expect(calls).toEqual(['post', 'patch', 'delete']);
  });
});
