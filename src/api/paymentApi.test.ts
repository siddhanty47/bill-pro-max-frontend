import { describe, expect, it } from 'vitest';
import { http } from 'msw';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';
import { setupStore } from '../store';
import { paymentApi } from './paymentApi';
import type { AllocationPreview, OpenDue } from '../types';

describe('paymentApi splits', () => {
  it("getOpenDues requests the party's dues", async () => {
    const store = setupStore();
    let url = '';
    const dues: OpenDue[] = [
      {
        kind: 'opening',
        openingSite: null,
        siteCode: null,
        dueDate: '2025-04-01',
        amount: 300,
        left: 300,
      },
    ];
    server.use(
      http.get(apiUrl('/businesses/b1/payments/open-dues'), ({ request }) => {
        url = request.url;
        return ok(dues);
      })
    );
    const res = await store.dispatch(
      paymentApi.endpoints.getOpenDues.initiate({ businessId: 'b1', partyId: 'p1' })
    );
    expect(new URL(url).searchParams.get('partyId')).toBe('p1');
    expect(res.data).toEqual(dues);
  });

  it('preview posts amount, site and typed rows', async () => {
    const store = setupStore();
    let body: unknown;
    const preview: AllocationPreview = { rows: [], unapplied: 50 };
    server.use(
      http.post(apiUrl('/businesses/b1/payments/allocation-preview'), async ({ request }) => {
        body = await request.json();
        return ok(preview);
      })
    );
    const input = {
      partyId: 'p1',
      amount: 50,
      siteCode: 'A',
      date: '2026-12-22',
      allocations: [{ billId: 'x', amount: 10 }],
    };
    const res = await store.dispatch(
      paymentApi.endpoints.previewAllocation.initiate({ businessId: 'b1', data: input })
    );
    expect(body).toEqual(input);
    expect(res).toEqual(expect.objectContaining({ data: preview }));
  });
});
