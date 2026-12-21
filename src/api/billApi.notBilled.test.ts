import { describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';
import { setupStore } from '../store';
import { billApi } from './billApi';
import type { NotBilledList } from '../types';

const base = '/businesses/b1/bills/not-billed';
const list: NotBilledList = {
  month: '2026-11',
  rows: [
    {
      partyId: 'p1',
      partyName: 'Acme',
      agreementId: 'A1',
      siteCode: 'X',
      uncovered: { from: '2026-11-16', to: '2026-11-30' },
      gaps: 1,
      why: 'part-billed',
      closed: false,
      estimate: 1200,
    },
  ],
  totals: { count: 1, estimate: 1200, skipped: 0 },
};

describe('billApi not billed', () => {
  it('gets a month, or last month when none is given', async () => {
    const store = setupStore();
    const months: (string | null)[] = [];
    server.use(
      http.get(apiUrl(base), ({ request }) => {
        months.push(new URL(request.url).searchParams.get('month'));
        return ok(list);
      })
    );
    const res = await store.dispatch(
      billApi.endpoints.getNotBilled.initiate({ businessId: 'b1', month: '2026-11' })
    );
    expect(res.data).toEqual(list);
    await store.dispatch(billApi.endpoints.getNotBilled.initiate({ businessId: 'b1' }));
    expect(months).toEqual(['2026-11', null]);
  });

  it('skips and undoes, then refetches the list', async () => {
    const store = setupStore();
    let gets = 0;
    const bodies: unknown[] = [];
    let deleted = '';
    server.use(
      http.get(apiUrl(base), () => {
        gets += 1;
        return ok(list);
      }),
      http.post(apiUrl(`${base}/skips`), async ({ request }) => {
        bodies.push(await request.json());
        return ok({ skipId: 's1' });
      }),
      http.delete(apiUrl(`${base}/skips/:skipId`), ({ params }) => {
        deleted = String(params.skipId);
        return new HttpResponse(null, { status: 204 });
      })
    );
    const sub = store.dispatch(
      billApi.endpoints.getNotBilled.initiate({ businessId: 'b1', month: '2026-11' })
    );
    await sub;
    const skip = { partyId: 'p1', agreementId: 'A1', month: '2026-11', reason: 'Waived' };
    const made = await store.dispatch(
      billApi.endpoints.skipNotBilled.initiate({ businessId: 'b1', data: skip })
    );
    expect(made.data).toEqual({ skipId: 's1' });
    expect(bodies).toEqual([skip]);
    await store.dispatch(
      billApi.endpoints.undoSkipNotBilled.initiate({ businessId: 'b1', skipId: 's1' })
    );
    expect(deleted).toBe('s1');
    await expect.poll(() => gets).toBeGreaterThanOrEqual(2);
    sub.unsubscribe();
  });
});
