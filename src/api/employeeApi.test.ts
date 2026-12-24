import { describe, expect, it } from 'vitest';
import { http } from 'msw';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';
import { setupStore } from '../store';
import { employeeApi } from './employeeApi';
import { payPolicyApi } from './payPolicyApi';

const tick = (): Promise<void> => new Promise(r => setTimeout(r, 0));

describe('employeeApi', () => {
  it('refetches pay policies (employee counts) after an employee is moved', async () => {
    const store = setupStore();
    let lists = 0;
    server.use(
      http.get(apiUrl('/businesses/b1/pay-policies'), () => {
        lists++;
        return ok([]);
      }),
      http.patch(apiUrl('/businesses/b1/employees/e1'), () => ok({ _id: 'e1' })),
      http.post(apiUrl('/businesses/b1/employees'), () => ok({ _id: 'e2' }))
    );
    const sub = store.dispatch(
      payPolicyApi.endpoints.getPayPolicies.initiate({ businessId: 'b1' })
    );
    await sub;
    await store.dispatch(
      employeeApi.endpoints.updateEmployee.initiate({
        businessId: 'b1',
        employeeId: 'e1',
        data: { payPolicyId: 'p2' },
      })
    );
    await tick();
    await tick();
    expect(lists).toBe(2);
    await store.dispatch(
      employeeApi.endpoints.createEmployee.initiate({
        businessId: 'b1',
        data: { name: 'New', type: 'worker' },
      })
    );
    await tick();
    await tick();
    expect(lists).toBe(3);
    sub.unsubscribe();
  });
});
