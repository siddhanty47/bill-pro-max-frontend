import { describe, expect, it } from 'vitest';
import { http } from 'msw';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';
import { setupStore } from '../store';
import { siteClosureApi } from './siteClosureApi';
import type { CloseSiteInput } from '../types';

const base = '/businesses/b1/site-closures';

describe('siteClosureApi', () => {
  it('previews, closes, reads and reopens a site', async () => {
    const store = setupStore();
    const seen: string[] = [];
    let body: unknown;
    server.use(
      http.get(apiUrl(`${base}/preview`), ({ request }) => {
        seen.push(`preview ${new URL(request.url).search}`);
        return ok({ agreementId: 'A1' });
      }),
      http.post(apiUrl(base), async ({ request }) => {
        body = await request.json();
        seen.push('close');
        return ok({ _id: 'sc1', agreementId: 'A1' });
      }),
      http.get(apiUrl(`${base}/by-agreement/A1`), () => {
        seen.push('by-agreement');
        return ok(null);
      }),
      http.delete(apiUrl(`${base}/sc1`), () => {
        seen.push('reopen');
        return ok(null);
      })
    );

    const previewReq = store.dispatch(
      siteClosureApi.endpoints.getClosurePreview.initiate({
        businessId: 'b1',
        agreementId: 'A1',
        closeDate: '2026-12-10',
      })
    );
    const preview = await previewReq;
    previewReq.unsubscribe();
    expect(preview.data).toEqual({ agreementId: 'A1' });

    const data: CloseSiteInput = {
      agreementId: 'A1',
      closeDate: '2026-12-10',
      reason: 'Client stopped paying',
      items: [{ itemId: 'i1', returned: 6, lost: 4 }],
      money: [],
    };
    const closed = await store.dispatch(
      siteClosureApi.endpoints.closeSite.initiate({ businessId: 'b1', data })
    );
    expect(closed.data).toEqual({ _id: 'sc1', agreementId: 'A1' });
    expect(body).toEqual(data);

    const readReq = store.dispatch(
      siteClosureApi.endpoints.getSiteClosureByAgreement.initiate({
        businessId: 'b1',
        agreementId: 'A1',
      })
    );
    const read = await readReq;
    readReq.unsubscribe();
    expect(read.data).toBeNull();

    await store.dispatch(
      siteClosureApi.endpoints.reopenSite.initiate({ businessId: 'b1', closureId: 'sc1' })
    );
    expect(seen).toEqual([
      'preview ?agreementId=A1&closeDate=2026-12-10',
      'close',
      'by-agreement',
      'reopen',
    ]);
  });
});
