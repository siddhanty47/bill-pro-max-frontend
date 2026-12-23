import { describe, expect, it, vi } from 'vitest';
import { http } from 'msw';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';
import { setupStore } from '../store';
import { depositApi } from './depositApi';
import { accountApi } from './accountApi';
import type { Deposit, PartyDeposits } from '../types';

const base = '/businesses/b1/parties/p1/deposits';
const entry = { _id: 'd1', kind: 'received', amount: 1000, siteCode: 'A' } as Deposit;
const deposits: PartyDeposits = {
  entries: [entry],
  summary: {
    sites: [
      {
        siteCode: 'A',
        purpose: 'security',
        agreed: 1500,
        received: 1000,
        refunded: 0,
        adjusted: 0,
        held: 1000,
        short: 500,
      },
    ],
    totalHeld: 1000,
    advanceHeld: 0,
  },
};

describe('depositApi', () => {
  it('gets a party’s deposits', async () => {
    const store = setupStore();
    server.use(http.get(apiUrl(base), () => ok(deposits)));
    const res = await store.dispatch(
      depositApi.endpoints.getPartyDeposits.initiate({ businessId: 'b1', partyId: 'p1' })
    );
    expect(res.data).toEqual(deposits);
  });

  it('record, adjust, update and delete hit their URLs and refetch the list', async () => {
    const store = setupStore();
    let lists = 0;
    const bodies: Record<string, unknown> = {};
    server.use(
      http.get(apiUrl(base), () => {
        lists += 1;
        return ok(deposits);
      }),
      http.post(apiUrl(base), async ({ request }) => {
        bodies.record = await request.json();
        return ok(entry);
      }),
      http.post(apiUrl(`${base}/adjust`), async ({ request }) => {
        bodies.adjust = await request.json();
        return ok({ deposit: entry, payment: { _id: 'pay1' } });
      }),
      http.patch(apiUrl(`${base}/d1`), async ({ request }) => {
        bodies.update = await request.json();
        return ok(entry);
      }),
      http.delete(apiUrl(`${base}/d1`), () => {
        bodies.delete = true;
        return ok(null);
      })
    );
    const sub = store.dispatch(
      depositApi.endpoints.getPartyDeposits.initiate({ businessId: 'b1', partyId: 'p1' })
    );
    await sub;
    expect(lists).toBe(1);

    const record = {
      kind: 'received' as const,
      siteCode: 'A',
      amount: 1000,
      date: '2026-05-10',
      method: 'cash' as const,
    };
    expect(
      await store.dispatch(
        depositApi.endpoints.recordDeposit.initiate({
          businessId: 'b1',
          partyId: 'p1',
          data: record,
        })
      )
    ).toEqual({ data: entry });
    await vi.waitFor(() => expect(lists).toBe(2));

    const adjust = { siteCode: 'A', amount: 200, date: '2026-05-11' };
    const adjusted = await store.dispatch(
      depositApi.endpoints.adjustDeposit.initiate({ businessId: 'b1', partyId: 'p1', data: adjust })
    );
    expect(adjusted.data?.payment).toEqual({ _id: 'pay1' });
    await vi.waitFor(() => expect(lists).toBe(3));

    await store.dispatch(
      depositApi.endpoints.updateDeposit.initiate({
        businessId: 'b1',
        partyId: 'p1',
        depositId: 'd1',
        data: { notes: 'x' },
      })
    );
    await store.dispatch(
      depositApi.endpoints.deleteDeposit.initiate({
        businessId: 'b1',
        partyId: 'p1',
        depositId: 'd1',
      })
    );
    await vi.waitFor(() => expect(lists).toBe(5));

    expect(bodies).toEqual({ record, adjust, update: { notes: 'x' }, delete: true });
    sub.unsubscribe();
  });
  it('every deposit change refetches account balances (deposits are transactions)', async () => {
    const store = setupStore();
    let accounts = 0;
    server.use(
      http.get(apiUrl('/businesses/b1/accounts'), () => {
        accounts += 1;
        return ok([]);
      }),
      http.post(apiUrl(base), () => ok(entry)),
      http.patch(apiUrl(`${base}/d1`), () => ok(entry)),
      http.delete(apiUrl(`${base}/d1`), () => ok(null))
    );
    await store.dispatch(accountApi.endpoints.getAccounts.initiate({ businessId: 'b1' }));
    expect(accounts).toBe(1);
    const args = { businessId: 'b1', partyId: 'p1' };
    await store.dispatch(
      depositApi.endpoints.recordDeposit.initiate({
        ...args,
        data: { kind: 'received', amount: 1, date: '2026-05-10', method: 'cash', accountId: 'a1' },
      })
    );
    await vi.waitFor(() => expect(accounts).toBe(2));
    await store.dispatch(
      depositApi.endpoints.updateDeposit.initiate({
        ...args,
        depositId: 'd1',
        data: { accountId: 'a2' },
      })
    );
    await vi.waitFor(() => expect(accounts).toBe(3));
    await store.dispatch(depositApi.endpoints.deleteDeposit.initiate({ ...args, depositId: 'd1' }));
    await vi.waitFor(() => expect(accounts).toBe(4));
  });
});
