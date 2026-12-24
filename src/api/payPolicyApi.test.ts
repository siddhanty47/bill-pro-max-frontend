import { describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';
import { setupStore } from '../store';
import { payPolicyApi } from './payPolicyApi';
import { holidayApi } from './holidayApi';
import type { Holiday, PayPolicy } from '../types';

const sitePolicy: PayPolicy = {
  _id: 'p1',
  businessId: 'b1',
  name: 'Site labour',
  payType: 'daily',
  shiftHours: 9,
  weeklyOffs: [0],
  overtime: { kind: 'hour_multiplier', value: 1.5 },
  offDayWork: { kind: 'day_multiplier', value: 2 },
  paidLeave: { per: 'year', days: 12, carryForward: false, carryCap: 0 },
  isDefault: true,
  isArchived: false,
  employeeCount: 4,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

const christmas: Holiday = {
  _id: 'h1',
  businessId: 'b1',
  date: '2026-12-25',
  name: 'Christmas',
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

const tick = (): Promise<void> => new Promise(r => setTimeout(r, 0));

describe('payPolicyApi', () => {
  it('lists policies with employee counts and refetches after a create', async () => {
    const store = setupStore();
    let lists = 0;
    let body: unknown;
    server.use(
      http.get(apiUrl('/businesses/b1/pay-policies'), () => {
        lists++;
        return ok([sitePolicy]);
      }),
      http.post(apiUrl('/businesses/b1/pay-policies'), async ({ request }) => {
        body = await request.json();
        return ok({ ...sitePolicy, _id: 'p2', name: 'Office', isDefault: false });
      })
    );
    const sub = store.dispatch(
      payPolicyApi.endpoints.getPayPolicies.initiate({ businessId: 'b1' })
    );
    expect((await sub).data).toEqual([sitePolicy]);
    await store.dispatch(
      payPolicyApi.endpoints.createPayPolicy.initiate({
        businessId: 'b1',
        data: { name: 'Office', payType: 'monthly' },
      })
    );
    expect(body).toEqual({ name: 'Office', payType: 'monthly' });
    await tick();
    expect(lists).toBe(2);
    sub.unsubscribe();
  });

  it('asks for archived policies, archives, unarchives, sets default and updates', async () => {
    const store = setupStore();
    const hits: string[] = [];
    let url = '';
    server.use(
      http.get(apiUrl('/businesses/b1/pay-policies'), ({ request }) => {
        url = request.url;
        return ok([sitePolicy]);
      }),
      http.post(apiUrl('/businesses/b1/pay-policies/p1/archive'), () => {
        hits.push('archive');
        return ok(sitePolicy);
      }),
      http.post(apiUrl('/businesses/b1/pay-policies/p1/unarchive'), () => {
        hits.push('unarchive');
        return ok(sitePolicy);
      }),
      http.post(apiUrl('/businesses/b1/pay-policies/p1/default'), () => {
        hits.push('default');
        return ok(sitePolicy);
      }),
      http.patch(apiUrl('/businesses/b1/pay-policies/p1'), async ({ request }) => {
        hits.push(`patch ${JSON.stringify(await request.json())}`);
        return ok(sitePolicy);
      })
    );
    await store.dispatch(
      payPolicyApi.endpoints.getPayPolicies.initiate({ businessId: 'b1', includeArchived: true })
    );
    expect(url).toContain('includeArchived=true');
    const ids = { businessId: 'b1', id: 'p1' };
    await store.dispatch(payPolicyApi.endpoints.archivePayPolicy.initiate(ids));
    await store.dispatch(payPolicyApi.endpoints.unarchivePayPolicy.initiate(ids));
    await store.dispatch(payPolicyApi.endpoints.setDefaultPayPolicy.initiate(ids));
    await store.dispatch(
      payPolicyApi.endpoints.updatePayPolicy.initiate({ ...ids, data: { shiftHours: 8 } })
    );
    expect(hits).toEqual(['archive', 'unarchive', 'default', 'patch {"shiftHours":8}']);
  });
});

describe('holidayApi', () => {
  it('lists a range and adds, edits and deletes holidays', async () => {
    const store = setupStore();
    let url = '';
    const hits: string[] = [];
    server.use(
      http.get(apiUrl('/businesses/b1/holidays'), ({ request }) => {
        url = request.url;
        return ok([christmas]);
      }),
      http.post(apiUrl('/businesses/b1/holidays'), async ({ request }) => {
        hits.push(`post ${JSON.stringify(await request.json())}`);
        return ok(christmas);
      }),
      http.patch(apiUrl('/businesses/b1/holidays/h1'), () => {
        hits.push('patch');
        return ok(christmas);
      }),
      http.delete(apiUrl('/businesses/b1/holidays/h1'), () => {
        hits.push('delete');
        return ok(null);
      })
    );
    const list = await store.dispatch(
      holidayApi.endpoints.getHolidays.initiate({
        businessId: 'b1',
        from: '2026-01-01',
        to: '2026-12-31',
      })
    );
    expect(list.data).toEqual([christmas]);
    expect(url).toContain('from=2026-01-01');
    expect(url).toContain('to=2026-12-31');
    await store.dispatch(
      holidayApi.endpoints.createHoliday.initiate({
        businessId: 'b1',
        data: { date: '2026-12-25', name: 'Christmas' },
      })
    );
    await store.dispatch(
      holidayApi.endpoints.updateHoliday.initiate({
        businessId: 'b1',
        id: 'h1',
        data: { name: 'X' },
      })
    );
    await store.dispatch(
      holidayApi.endpoints.deleteHoliday.initiate({ businessId: 'b1', id: 'h1' })
    );
    expect(hits).toEqual(['post {"date":"2026-12-25","name":"Christmas"}', 'patch', 'delete']);
  });

  it('surfaces a duplicate-date conflict', async () => {
    const store = setupStore();
    server.use(
      http.post(apiUrl('/businesses/b1/holidays'), () =>
        HttpResponse.json(
          {
            success: false,
            error: { code: 'CONFLICT', message: 'A holiday is already set on that date' },
          },
          { status: 409 }
        )
      )
    );
    const res = await store.dispatch(
      holidayApi.endpoints.createHoliday.initiate({
        businessId: 'b1',
        data: { date: '2026-12-25', name: 'X' },
      })
    );
    expect('error' in res && res.error).toMatchObject({ status: 409 });
  });
});
