import { describe, expect, it } from 'vitest';
import { delay, http, HttpResponse } from 'msw';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';
import { setupStore } from '../store';
import { attendanceApi } from './attendanceApi';
import type { TeamDay } from '../types';

const tick = (): Promise<void> => new Promise(r => setTimeout(r, 0));

const day: TeamDay = {
  date: '2026-12-24',
  holiday: null,
  rows: [
    {
      employeeId: 'e1',
      name: 'Ravi',
      policyName: 'Crew',
      shiftHours: 9,
      isOffDay: false,
      status: null,
      overtimeHours: 0,
      notes: '',
    },
  ],
  counts: { present: 1, absent: 0, halfDay: 0, leave: 0, overtimeHours: 0 },
};

const cached = (store: ReturnType<typeof setupStore>) =>
  attendanceApi.endpoints.getTeamDay.select({ businessId: 'b1', date: '2026-12-24' })(
    store.getState()
  ).data?.data;

describe('attendanceApi bulk save', () => {
  it('patches a cached team day before the server answers', async () => {
    const store = setupStore();
    let release: () => void = () => {};
    const answered = new Promise<void>(r => (release = r));
    server.use(
      http.get(apiUrl('/businesses/b1/attendance/day'), () => ok(day)),
      http.put(apiUrl('/businesses/b1/attendance/bulk'), async () => {
        await answered;
        return ok({ saved: 1, deleted: 0 });
      })
    );
    const sub = store.dispatch(
      attendanceApi.endpoints.getTeamDay.initiate({ businessId: 'b1', date: '2026-12-24' })
    );
    await sub;
    const save = store.dispatch(
      attendanceApi.endpoints.bulkMarkAttendance.initiate({
        businessId: 'b1',
        entries: [{ employeeId: 'e1', date: '2026-12-24', status: 'absent', overtimeHours: 2 }],
      })
    );
    await tick();
    expect(cached(store)?.rows[0]).toMatchObject({ status: 'absent', overtimeHours: 2 });
    expect(cached(store)?.counts).toMatchObject({ present: 0, absent: 1, overtimeHours: 2 });
    release();
    await save;
    sub.unsubscribe();
  });

  it('rolls back when the server refuses', async () => {
    const store = setupStore();
    server.use(
      http.get(apiUrl('/businesses/b1/attendance/day'), () => ok(day)),
      http.put(apiUrl('/businesses/b1/attendance/bulk'), async () => {
        await delay(5);
        return HttpResponse.json(
          { success: false, error: { code: 'X', message: 'No' } },
          { status: 500 }
        );
      })
    );
    const sub = store.dispatch(
      attendanceApi.endpoints.getTeamDay.initiate({ businessId: 'b1', date: '2026-12-24' })
    );
    await sub;
    await store.dispatch(
      attendanceApi.endpoints.bulkMarkAttendance.initiate({
        businessId: 'b1',
        entries: [{ employeeId: 'e1', date: '2026-12-24', status: 'absent' }],
      })
    );
    await tick();
    expect(cached(store)?.rows[0].status).toBeNull();
    sub.unsubscribe();
  });

  it('a failed save does not undo another save made meanwhile, and the day is fetched again', async () => {
    const store = setupStore();
    const two: TeamDay = {
      ...day,
      rows: [day.rows[0], { ...day.rows[0], employeeId: 'e2', name: 'Sita' }],
      counts: { ...day.counts, present: 2 },
    };
    let fetches = 0;
    let failFirst: () => void = () => {};
    const firstDone = new Promise<void>(r => (failFirst = r));
    server.use(
      http.get(apiUrl('/businesses/b1/attendance/day'), () => {
        fetches++;
        return ok(
          fetches === 1
            ? two
            : { ...two, rows: [two.rows[0], { ...two.rows[1], status: 'absent' }] }
        );
      }),
      http.put(apiUrl('/businesses/b1/attendance/bulk'), async ({ request }) => {
        const body = (await request.json()) as { entries: { employeeId: string }[] };
        if (body.entries[0].employeeId === 'e1') {
          await firstDone;
          return HttpResponse.json(
            { success: false, error: { code: 'X', message: 'No' } },
            { status: 500 }
          );
        }
        return ok({ saved: 1, deleted: 0 });
      })
    );
    const sub = store.dispatch(
      attendanceApi.endpoints.getTeamDay.initiate({ businessId: 'b1', date: '2026-12-24' })
    );
    await sub;
    const first = store.dispatch(
      attendanceApi.endpoints.bulkMarkAttendance.initiate({
        businessId: 'b1',
        entries: [{ employeeId: 'e1', date: '2026-12-24', status: 'absent' }],
      })
    );
    await tick();
    await store.dispatch(
      attendanceApi.endpoints.bulkMarkAttendance.initiate({
        businessId: 'b1',
        entries: [{ employeeId: 'e2', date: '2026-12-24', status: 'absent' }],
      })
    );
    failFirst();
    await first;
    await tick();
    const rows = cached(store)?.rows;
    expect(rows?.[0].status).toBeNull();
    expect(rows?.[1].status).toBe('absent');
    await tick();
    await tick();
    expect(fetches).toBe(2);
    sub.unsubscribe();
  });
});
