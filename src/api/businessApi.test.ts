import { describe, expect, it } from 'vitest';
import { http } from 'msw';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';
import { setupStore } from '../store';
import { billApi } from './billApi';
import { businessApi } from './businessApi';

describe('businessApi', () => {
  it.each([
    ['the SAC changes (an open draft shows it)', { settings: { sacCode: '997319' } }, 2],
    ['another setting changes', { settings: { currency: 'INR' } }, 1],
  ])('bill reads after %s: %s', async (_name, data, reads) => {
    let hits = 0;
    server.use(
      http.get(apiUrl('/businesses/b1/bills/bill1'), () => {
        hits += 1;
        return ok({ _id: 'bill1' });
      }),
      http.patch(apiUrl('/businesses/b1'), () => ok({ _id: 'b1' }))
    );
    const store = setupStore();
    await store.dispatch(billApi.endpoints.getBill.initiate({ businessId: 'b1', billId: 'bill1' }));
    await store.dispatch(businessApi.endpoints.updateBusiness.initiate({ businessId: 'b1', data }));
    await new Promise(r => setTimeout(r, 50));
    expect(hits).toBe(reads);
  });
});
