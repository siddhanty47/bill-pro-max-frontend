import { afterEach, describe, expect, it, vi } from 'vitest';
import { http } from 'msw';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';
import { setupStore } from '../store';
import { quotationApi } from './quotationApi';
import type { CreateQuotationInput, Quotation } from '../types';

const { createObjectURL, revokeObjectURL } = URL;
afterEach(() => {
  Object.assign(URL, { createObjectURL, revokeObjectURL });
  vi.restoreAllMocks();
});

const quote = { _id: 'q1', id: 'q1', quotationNumber: 'QT/2026-27/0001' } as Quotation;
const terms = { billingCycle: 'monthly', paymentDueDays: 30 } as const;
const input: CreateQuotationInput = {
  partyId: 'p1',
  siteCode: 'S1',
  startDate: '2026-12-10',
  terms,
  rates: [{ itemId: 'i1', ratePerDay: 5, damageRate: 50 }],
};

describe('quotationApi', () => {
  it('lists with only the non-empty filters and unwraps the page', async () => {
    const store = setupStore();
    let params = new URLSearchParams();
    server.use(
      http.get(apiUrl('/businesses/b1/quotations'), ({ request }) => {
        params = new URL(request.url).searchParams;
        return Response.json({
          success: true,
          data: [quote],
          pagination: { page: 2, pageSize: 10, total: 11, totalPages: 2 },
        });
      })
    );
    const res = await store.dispatch(
      quotationApi.endpoints.getQuotations.initiate({
        businessId: 'b1',
        status: 'expired',
        q: 'QT',
        partyId: '',
        page: 2,
        limit: 10,
      })
    );
    expect(res.data).toEqual({ rows: [quote], page: 2, pageSize: 10, total: 11 });
    expect(params.get('status')).toBe('expired');
    expect(params.get('limit')).toBe('10');
    expect(params.has('partyId')).toBe(false);
  });

  it('create posts the body and the list refetches', async () => {
    const store = setupStore();
    let lists = 0;
    let body: unknown;
    server.use(
      http.get(apiUrl('/businesses/b1/quotations'), () => {
        lists += 1;
        return Response.json({ success: true, data: [], pagination: { page: 1, pageSize: 20 } });
      }),
      http.post(apiUrl('/businesses/b1/quotations'), async ({ request }) => {
        body = await request.json();
        return ok(quote);
      })
    );
    const sub = store.dispatch(quotationApi.endpoints.getQuotations.initiate({ businessId: 'b1' }));
    await sub;
    expect(lists).toBe(1);

    const res = await store.dispatch(
      quotationApi.endpoints.createQuotation.initiate({ businessId: 'b1', data: input })
    );
    expect(res).toEqual({ data: quote });
    expect(body).toEqual(input);
    await vi.waitFor(() => expect(lists).toBe(2));
    sub.unsubscribe();
  });

  it('gets, updates, duplicates, declines and deletes', async () => {
    const store = setupStore();
    const seen: string[] = [];
    let declineBody: unknown;
    server.use(
      http.get(apiUrl('/businesses/b1/quotations/q1'), () => ok(quote)),
      http.patch(apiUrl('/businesses/b1/quotations/q1'), () => {
        seen.push('patch');
        return ok(quote);
      }),
      http.post(apiUrl('/businesses/b1/quotations/q1/duplicate'), () => {
        seen.push('duplicate');
        return ok(quote);
      }),
      http.post(apiUrl('/businesses/b1/quotations/q1/decline'), async ({ request }) => {
        declineBody = await request.json();
        return ok(quote);
      }),
      http.delete(apiUrl('/businesses/b1/quotations/q1'), () => {
        seen.push('delete');
        return Response.json({ success: true });
      })
    );
    const got = await store.dispatch(
      quotationApi.endpoints.getQuotation.initiate({ businessId: 'b1', id: 'q1' })
    );
    expect(got.data).toEqual(quote);
    await store.dispatch(
      quotationApi.endpoints.updateQuotation.initiate({
        businessId: 'b1',
        id: 'q1',
        data: { validUntil: '2027-01-01' },
      })
    );
    await store.dispatch(
      quotationApi.endpoints.duplicateQuotation.initiate({ businessId: 'b1', id: 'q1' })
    );
    await store.dispatch(
      quotationApi.endpoints.declineQuotation.initiate({
        businessId: 'b1',
        id: 'q1',
        reason: 'Too dear',
      })
    );
    await store.dispatch(
      quotationApi.endpoints.deleteQuotation.initiate({ businessId: 'b1', id: 'q1' })
    );
    expect(seen).toEqual(['patch', 'duplicate', 'delete']);
    expect(declineBody).toEqual({ reason: 'Too dear' });
  });

  it('convert sends startDate and gate fields, and ?dryRun=true only when asked', async () => {
    const store = setupStore();
    const calls: { dry: string | null; body: unknown }[] = [];
    server.use(
      http.post(apiUrl('/businesses/b1/quotations/q1/convert'), async ({ request }) => {
        const dry = new URL(request.url).searchParams.get('dryRun');
        calls.push({ dry, body: await request.json() });
        return dry
          ? ok({ dryRun: true, report: { billed: [] } })
          : ok({ ...quote, status: 'converted' });
      })
    );
    const preview = await store.dispatch(
      quotationApi.endpoints.convertQuotation.initiate({
        businessId: 'b1',
        id: 'q1',
        data: { startDate: '2026-12-10' },
        dryRun: true,
      })
    );
    expect(preview.data).toMatchObject({ dryRun: true });
    const written = await store.dispatch(
      quotationApi.endpoints.convertQuotation.initiate({
        businessId: 'b1',
        id: 'q1',
        data: { startDate: '2026-12-10' },
        reason: 'Handover',
        confirmNegative: true,
      })
    );
    expect(written.data).toMatchObject({ status: 'converted' });
    expect(calls).toEqual([
      { dry: 'true', body: { startDate: '2026-12-10' } },
      {
        dry: null,
        body: { startDate: '2026-12-10', reason: 'Handover', confirmNegative: true },
      },
    ]);
  });

  it('a dry-run convert refetches nothing, a real one refetches the list', async () => {
    const store = setupStore();
    let lists = 0;
    server.use(
      http.get(apiUrl('/businesses/b1/quotations'), () => {
        lists += 1;
        return Response.json({ success: true, data: [], pagination: { page: 1, pageSize: 20 } });
      }),
      http.post(apiUrl('/businesses/b1/quotations/q1/convert'), ({ request }) =>
        new URL(request.url).searchParams.get('dryRun')
          ? ok({ dryRun: true, report: {} })
          : ok(quote)
      )
    );
    const sub = store.dispatch(quotationApi.endpoints.getQuotations.initiate({ businessId: 'b1' }));
    await sub;
    await store.dispatch(
      quotationApi.endpoints.convertQuotation.initiate({
        businessId: 'b1',
        id: 'q1',
        dryRun: true,
      })
    );
    expect(lists).toBe(1);
    await store.dispatch(
      quotationApi.endpoints.convertQuotation.initiate({ businessId: 'b1', id: 'q1' })
    );
    await vi.waitFor(() => expect(lists).toBe(2));
    sub.unsubscribe();
  });

  it('downloads the PDF and saves it under the given name', async () => {
    const store = setupStore();
    server.use(
      http.get(
        apiUrl('/businesses/b1/quotations/q1/pdf'),
        () => new Response('%PDF', { headers: { 'Content-Type': 'application/pdf' } })
      )
    );
    const saved: string[] = [];
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:q'), revokeObjectURL: vi.fn() });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement
    ) {
      saved.push(this.download);
    });
    const res = await store.dispatch(
      quotationApi.endpoints.downloadQuotationPdf.initiate({
        businessId: 'b1',
        id: 'q1',
        fileName: 'quotation-QT-2026-27-0001.pdf',
      })
    );
    expect(res.data).toBeNull();
    expect(saved).toEqual(['quotation-QT-2026-27-0001.pdf']);
  });
});
