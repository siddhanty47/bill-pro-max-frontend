import { describe, expect, it } from 'vitest';
import { http } from 'msw';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';
import { setupStore } from '../store';
import { accountApi } from './accountApi';
import type { Account } from '../types';

const cash: Account = {
  _id: 'a1',
  businessId: 'b1',
  name: 'Cash in hand',
  kind: 'cash',
  openingBalance: 0,
  openingDate: '2000-01-01T00:00:00.000Z',
  isActive: true,
  isDefault: true,
  balance: 1300,
};

describe('accountApi', () => {
  it('lists accounts and refetches after a create', async () => {
    const store = setupStore();
    let lists = 0;
    let body: unknown;
    server.use(
      http.get(apiUrl('/businesses/b1/accounts'), () => {
        lists++;
        return ok([cash]);
      }),
      http.post(apiUrl('/businesses/b1/accounts'), async ({ request }) => {
        body = await request.json();
        return ok({ ...cash, _id: 'a2', name: 'HDFC current', kind: 'bank' });
      })
    );
    const sub = store.dispatch(accountApi.endpoints.getAccounts.initiate({ businessId: 'b1' }));
    const first = await sub;
    expect(first.data).toEqual([cash]);

    await store.dispatch(
      accountApi.endpoints.createAccount.initiate({
        businessId: 'b1',
        data: {
          name: 'HDFC current',
          kind: 'bank',
          openingBalance: -2000,
          openingDate: '2026-04-01',
        },
      })
    );
    expect(body).toEqual({
      name: 'HDFC current',
      kind: 'bank',
      openingBalance: -2000,
      openingDate: '2026-04-01',
    });
    await new Promise(r => setTimeout(r, 0));
    await store.dispatch(accountApi.endpoints.getAccounts.initiate({ businessId: 'b1' }));
    expect(lists).toBe(2);
    sub.unsubscribe();
  });

  it('asks for archived accounts when told to, and archives', async () => {
    const store = setupStore();
    let url = '';
    let archived = false;
    server.use(
      http.get(apiUrl('/businesses/b1/accounts'), ({ request }) => {
        url = request.url;
        return ok([cash]);
      }),
      http.post(apiUrl('/businesses/b1/accounts/a1/archive'), () => {
        archived = true;
        return ok({ ...cash, isActive: false });
      }),
      http.patch(apiUrl('/businesses/b1/accounts/a1'), () => ok({ ...cash, name: 'Cash' }))
    );
    await store.dispatch(
      accountApi.endpoints.getAccounts.initiate({ businessId: 'b1', includeArchived: true })
    );
    expect(url).toContain('includeArchived=true');
    await store.dispatch(
      accountApi.endpoints.archiveAccount.initiate({ businessId: 'b1', accountId: 'a1' })
    );
    expect(archived).toBe(true);
    const res = await store.dispatch(
      accountApi.endpoints.updateAccount.initiate({
        businessId: 'b1',
        accountId: 'a1',
        data: { name: 'Cash' },
      })
    );
    expect(res).toEqual(
      expect.objectContaining({ data: expect.objectContaining({ name: 'Cash' }) })
    );
  });
});
