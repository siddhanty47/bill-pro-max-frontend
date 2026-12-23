import { describe, expect, it } from 'vitest';
import { http } from 'msw';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';
import { setupStore } from '../store';
import { salaryApi } from './salaryApi';
import { employeeApi } from './employeeApi';
import type { SalaryMonth } from '../types';

const MONTH: SalaryMonth = {
  month: '2026-11',
  earned: 30000,
  carriedIn: 0,
  paid: 0,
  due: 30000,
  carriedOut: 0,
  status: 'due',
  payments: [],
};
const base = '/businesses/b1/employees/e1/salary';

describe('salaryApi', () => {
  it('reads an employee month and refetches it after a payment', async () => {
    const store = setupStore();
    const urls: string[] = [];
    let body: unknown;
    server.use(
      http.get(apiUrl(base), ({ request }) => {
        urls.push(request.url);
        return ok(MONTH);
      }),
      http.post(apiUrl(`${base}/payments`), async ({ request }) => {
        body = await request.json();
        return ok({ _id: 'p1', kind: 'salary' });
      })
    );
    const args = { businessId: 'b1', employeeId: 'e1', month: '2026-11' };
    const sub = store.dispatch(salaryApi.endpoints.getSalaryMonth.initiate(args));
    expect((await sub).data).toEqual(MONTH);
    expect(new URL(urls[0]).searchParams.get('month')).toBe('2026-11');

    const data = {
      month: '2026-11',
      amount: 30000,
      date: '2026-12-01',
      method: 'cash' as const,
      accountId: 'cash1',
    };
    await store.dispatch(
      salaryApi.endpoints.paySalary.initiate({ businessId: 'b1', employeeId: 'e1', data })
    );
    expect(body).toEqual(data);
    await new Promise(r => setTimeout(r, 0));
    expect(urls).toHaveLength(2);
    sub.unsubscribe();
  });

  it('patches one salary payment', async () => {
    const store = setupStore();
    let body: unknown;
    server.use(
      http.patch(apiUrl(`${base}/payments/p1`), async ({ request }) => {
        body = await request.json();
        return ok({ _id: 'p1', amount: 25000 });
      })
    );
    const res = await store.dispatch(
      salaryApi.endpoints.updateSalaryPayment.initiate({
        businessId: 'b1',
        employeeId: 'e1',
        paymentId: 'p1',
        data: { amount: 25000 },
      })
    );
    expect(body).toEqual({ amount: 25000 });
    expect(res).toEqual(expect.objectContaining({ data: { _id: 'p1', amount: 25000 } }));
  });

  it('refetches the month after the employee is edited (a new rate changes what was earned)', async () => {
    const store = setupStore();
    let reads = 0;
    server.use(
      http.get(apiUrl(base), () => {
        reads += 1;
        return ok(MONTH);
      }),
      http.patch(apiUrl('/businesses/b1/employees/e1'), () => ok({ _id: 'e1' }))
    );
    const args = { businessId: 'b1', employeeId: 'e1', month: '2026-11' };
    const sub = store.dispatch(salaryApi.endpoints.getSalaryMonth.initiate(args));
    await sub;
    await store.dispatch(
      employeeApi.endpoints.updateEmployee.initiate({
        businessId: 'b1',
        employeeId: 'e1',
        data: { monthlySalary: 25000 },
      })
    );
    await new Promise(r => setTimeout(r, 0));
    expect(reads).toBe(2);
    sub.unsubscribe();
  });
});
