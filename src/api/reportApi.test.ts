import { describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';
import { setupStore } from '../store';
import { reportApi } from './reportApi';
import type { ReportRun } from '../types';

vi.mock('../utils/download', () => ({ saveBlob: vi.fn() }));

const run: ReportRun = {
  _id: 'r1',
  type: 'party-ledger',
  params: { partyId: 'p1', from: '2026-04-01', to: '2026-04-30' },
  title: 'ABC · 01 Apr 2026 – 30 Apr 2026',
  lastRunAt: '2026-12-04T10:00:00.000Z',
  lastRunBy: { userId: 'u1', name: 'Asha' },
  lastFormat: 'view',
  runCount: 1,
};

const paged = (rows: ReportRun[]) =>
  HttpResponse.json({
    success: true,
    data: rows,
    pagination: {
      page: 1,
      pageSize: 20,
      total: rows.length,
      totalPages: 1,
      hasNext: false,
      hasPrev: false,
    },
    message: 'ok',
    timestamp: '',
  });

describe('reportApi', () => {
  it('loads the catalog', async () => {
    const store = setupStore();
    const entry = {
      type: 'party-ledger',
      title: 'Party ledger',
      description: 'd',
      category: 'parties',
    };
    server.use(http.get(apiUrl('/businesses/b1/reports/catalog'), () => ok([entry])));
    const res = await store.dispatch(
      reportApi.endpoints.getReportCatalog.initiate({ businessId: 'b1' })
    );
    expect(res.data).toEqual([entry]);
  });

  it('sends report params as a query string without empty values', async () => {
    const store = setupStore();
    let search = '';
    server.use(
      http.get(apiUrl('/businesses/b1/reports/party-ledger/data'), ({ request }) => {
        search = new URL(request.url).search;
        return ok({ type: 'ledger' });
      })
    );
    const res = await store.dispatch(
      reportApi.endpoints.getReportData.initiate({
        businessId: 'b1',
        type: 'party-ledger',
        params: { partyId: 'p1', from: '2026-04-01', to: '2026-04-30', siteCode: '' },
      })
    );
    expect(res.data).toEqual({ type: 'ledger' });
    const params = new URLSearchParams(search);
    expect(params.get('partyId')).toBe('p1');
    expect(params.get('from')).toBe('2026-04-01');
    expect(params.has('siteCode')).toBe(false);
  });

  it('refreshes the history after a report runs', async () => {
    const store = setupStore();
    let calls = 0;
    server.use(
      http.get(apiUrl('/businesses/b1/reports/runs'), () => {
        calls += 1;
        return paged([run]);
      }),
      http.get(apiUrl('/businesses/b1/reports/party-ledger/data'), () => ok({ type: 'ledger' }))
    );
    const sub = store.dispatch(
      reportApi.endpoints.getReportRuns.initiate({ businessId: 'b1', page: 1 })
    );
    await sub;
    expect(calls).toBe(1);
    await store.dispatch(
      reportApi.endpoints.getReportData.initiate({
        businessId: 'b1',
        type: 'party-ledger',
        params: run.params,
      })
    );
    await vi.waitFor(() => expect(calls).toBe(2));
    sub.unsubscribe();
  });

  it('passes type and party filters to the history and pages it', async () => {
    const store = setupStore();
    let search = '';
    server.use(
      http.get(apiUrl('/businesses/b1/reports/runs'), ({ request }) => {
        search = new URL(request.url).search;
        return paged([run]);
      })
    );
    const res = await store.dispatch(
      reportApi.endpoints.getReportRuns.initiate({
        businessId: 'b1',
        page: 2,
        partyId: 'p1',
        type: 'party-ledger',
      })
    );
    expect(res.data?.rows).toEqual([run]);
    expect(res.data?.total).toBe(1);
    const params = new URLSearchParams(search);
    expect(params.get('partyId')).toBe('p1');
    expect(params.get('type')).toBe('party-ledger');
    expect(params.get('page')).toBe('2');
  });

  it('downloads a PDF with the report params and refreshes history', async () => {
    const store = setupStore();
    let search = '';
    let runsCalls = 0;
    server.use(
      http.get(apiUrl('/businesses/b1/reports/runs'), () => {
        runsCalls += 1;
        return paged([]);
      }),
      http.get(apiUrl('/businesses/b1/reports/party-ledger/pdf'), ({ request }) => {
        search = new URL(request.url).search;
        return new Response('%PDF', { headers: { 'Content-Type': 'application/pdf' } });
      })
    );
    const sub = store.dispatch(
      reportApi.endpoints.getReportRuns.initiate({ businessId: 'b1', page: 1 })
    );
    await sub;
    const res = await store.dispatch(
      reportApi.endpoints.downloadReport.initiate({
        businessId: 'b1',
        type: 'party-ledger',
        params: run.params,
        format: 'pdf',
        fileName: 'ledger.pdf',
      })
    );
    expect(res.error).toBeUndefined();
    expect(new URLSearchParams(search).get('partyId')).toBe('p1');
    await vi.waitFor(() => expect(runsCalls).toBe(2));
    sub.unsubscribe();
  });

  it('deleting a run refreshes the history', async () => {
    const store = setupStore();
    let calls = 0;
    server.use(
      http.get(apiUrl('/businesses/b1/reports/runs'), () => {
        calls += 1;
        return paged([]);
      }),
      http.delete(apiUrl('/businesses/b1/reports/runs/r1'), () => ok(null))
    );
    const sub = store.dispatch(
      reportApi.endpoints.getReportRuns.initiate({ businessId: 'b1', page: 1 })
    );
    await sub;
    await store.dispatch(
      reportApi.endpoints.deleteReportRun.initiate({ businessId: 'b1', runId: 'r1' })
    );
    await vi.waitFor(() => expect(calls).toBe(2));
    sub.unsubscribe();
  });
});
