import { describe, expect, it } from 'vitest';
import { http } from 'msw';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';
import { setupStore } from '../store';
import { paymentApi } from './paymentApi';
import { billApi } from './billApi';
import { billNoteApi } from './billNoteApi';
import { partyApi } from './partyApi';
import { accountApi } from './accountApi';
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

describe('payment splits stay fresh', () => {
  it('issuing a bill, sending it, issuing a note or changing a party or site refetches a payment', async () => {
    const store = setupStore();
    let gets = 0;
    server.use(
      http.get(apiUrl('/businesses/b1/payments/pay1'), () => {
        gets += 1;
        return ok({ _id: 'pay1' });
      }),
      http.patch(apiUrl('/businesses/b1/bills/bill1/status'), () => ok({ _id: 'bill1' })),
      http.post(apiUrl('/businesses/b1/bills/bill1/send'), () => ok(null)),
      http.post(apiUrl('/businesses/b1/bill-notes/n1/issue'), () => ok({ _id: 'n1' })),
      http.patch(apiUrl('/businesses/b1/parties/p1'), () => ok({ _id: 'p1' })),
      http.patch(apiUrl('/businesses/b1/parties/p1/sites/A'), () => ok({ _id: 'p1' }))
    );
    const sub = store.dispatch(
      paymentApi.endpoints.getPayment.initiate({ businessId: 'b1', paymentId: 'pay1' })
    );
    await sub;
    const settle = () => new Promise(r => setTimeout(r, 50));
    await store.dispatch(
      billApi.endpoints.updateBillStatus.initiate({
        businessId: 'b1',
        billId: 'bill1',
        status: 'sent',
      })
    );
    await settle();
    expect(gets).toBe(2);
    await store.dispatch(
      billApi.endpoints.sendBillEmail.initiate({ businessId: 'b1', billId: 'bill1' })
    );
    await settle();
    expect(gets).toBe(3);
    await store.dispatch(
      billNoteApi.endpoints.issueBillNote.initiate({ businessId: 'b1', noteId: 'n1' })
    );
    await settle();
    expect(gets).toBe(4);
    await store.dispatch(
      partyApi.endpoints.updateParty.initiate({ businessId: 'b1', partyId: 'p1', data: {} })
    );
    await settle();
    expect(gets).toBe(5);
    await store.dispatch(
      partyApi.endpoints.updateSite.initiate({
        businessId: 'b1',
        partyId: 'p1',
        siteCode: 'A',
        data: { code: 'B' },
      })
    );
    await settle();
    expect(gets).toBe(6);
    sub.unsubscribe();
  });
});

describe('paymentApi party payments', () => {
  it('asks for party-money kinds only (deposits live in the party deposits)', async () => {
    const store = setupStore();
    let search = '';
    server.use(
      http.get(apiUrl('/businesses/b1/payments'), ({ request }) => {
        search = new URL(request.url).search;
        return ok([]);
      })
    );
    await store.dispatch(
      paymentApi.endpoints.getPaymentsByParty.initiate({ businessId: 'b1', partyId: 'p1' })
    );
    const params = new URLSearchParams(search);
    expect(params.get('partyId')).toBe('p1');
    expect(params.get('ledgerKinds')).toBe('true');
  });
});

describe('paymentApi cash entries', () => {
  it('createCashEntry posts to /payments/entries and refetches accounts', async () => {
    const store = setupStore();
    let body: unknown;
    let lists = 0;
    server.use(
      http.get(apiUrl('/businesses/b1/accounts'), () => {
        lists += 1;
        return ok([]);
      }),
      http.post(apiUrl('/businesses/b1/payments/entries'), async ({ request }) => {
        body = await request.json();
        return ok({ _id: 'e1', kind: 'expense' });
      })
    );
    const sub = store.dispatch(accountApi.endpoints.getAccounts.initiate({ businessId: 'b1' }));
    await sub;
    const data = {
      kind: 'expense' as const,
      category: 'Fuel',
      amount: 300,
      date: '2026-12-10',
      method: 'cash' as const,
      accountId: 'cash1',
    };

    const res = await store.dispatch(
      paymentApi.endpoints.createCashEntry.initiate({ businessId: 'b1', data })
    );

    expect(body).toEqual(data);
    expect(res).toEqual(expect.objectContaining({ data: { _id: 'e1', kind: 'expense' } }));
    await new Promise(r => setTimeout(r, 0));
    expect(lists).toBe(2);
    sub.unsubscribe();
  });

  it('updateCashEntry patches /payments/entries/:id', async () => {
    const store = setupStore();
    let body: unknown;
    server.use(
      http.patch(apiUrl('/businesses/b1/payments/entries/e1'), async ({ request }) => {
        body = await request.json();
        return ok({ _id: 'e1', amount: 450 });
      })
    );

    const res = await store.dispatch(
      paymentApi.endpoints.updateCashEntry.initiate({
        businessId: 'b1',
        entryId: 'e1',
        data: { amount: 450 },
      })
    );

    expect(body).toEqual({ amount: 450 });
    expect(res).toEqual(expect.objectContaining({ data: { _id: 'e1', amount: 450 } }));
  });
});
