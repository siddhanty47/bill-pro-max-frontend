import { describe, expect, it } from 'vitest';
import { http } from 'msw';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';
import { setupStore } from '../store';
import { attendanceApi } from './attendanceApi';
import { attendanceRequestApi } from './attendanceRequestApi';

const tick = (): Promise<void> => new Promise(r => setTimeout(r, 10));

describe('attendanceRequestApi', () => {
  it('approving invalidates requests, the team day and the month', async () => {
    const store = setupStore();
    const hits = { requests: 0, day: 0, month: 0, count: 0 };
    server.use(
      http.get(apiUrl('/businesses/b1/attendance-requests'), () => {
        hits.requests += 1;
        return ok([]);
      }),
      http.get(apiUrl('/businesses/b1/attendance-requests/pending-count'), () => {
        hits.count += 1;
        return ok({ count: 1 });
      }),
      http.get(apiUrl('/businesses/b1/attendance/day'), () => {
        hits.day += 1;
        return ok({ date: '2026-12-24', holiday: null, rows: [], counts: {} });
      }),
      http.get(apiUrl('/businesses/b1/employees/e1/attendance/month'), () => {
        hits.month += 1;
        return ok({ month: 12, year: 2026, days: [], breakdown: {} });
      }),
      http.post(apiUrl('/businesses/b1/attendance-requests/r1/approve'), () =>
        ok({ _id: 'r1', state: 'approved' })
      )
    );
    const subs = [
      store.dispatch(
        attendanceRequestApi.endpoints.getAttendanceRequests.initiate({ businessId: 'b1' })
      ),
      store.dispatch(
        attendanceRequestApi.endpoints.getPendingRequestCount.initiate({ businessId: 'b1' })
      ),
      store.dispatch(
        attendanceApi.endpoints.getTeamDay.initiate({ businessId: 'b1', date: '2026-12-24' })
      ),
      store.dispatch(
        attendanceApi.endpoints.getEmployeeMonth.initiate({
          businessId: 'b1',
          employeeId: 'e1',
          month: 12,
          year: 2026,
        })
      ),
    ];
    await Promise.all(subs);
    await store.dispatch(
      attendanceRequestApi.endpoints.approveAttendanceRequest.initiate({
        businessId: 'b1',
        requestId: 'r1',
        note: 'OK',
      })
    );
    await tick();
    expect(hits).toEqual({ requests: 2, day: 2, month: 2, count: 2 });
    subs.forEach(s => s.unsubscribe());
  });

  it('sends the list filters as query params', async () => {
    const store = setupStore();
    let seen = '';
    server.use(
      http.get(apiUrl('/businesses/b1/attendance-requests'), ({ request }) => {
        seen = new URL(request.url).search;
        return ok([]);
      })
    );
    await store.dispatch(
      attendanceRequestApi.endpoints.getAttendanceRequests.initiate({
        businessId: 'b1',
        state: 'pending',
        employeeId: 'e1',
      })
    );
    expect(seen).toBe('?state=pending&employeeId=e1');
  });
});
