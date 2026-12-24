import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { AttendancePage } from './AttendancePage';
import { renderWithProviders, signedIn } from '../test/render';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';
import type { BulkAttendanceEntry, TeamDay, User } from '../types';

const asUser = (id: string) => {
  const state = signedIn();
  return {
    ...state,
    auth: { ...state.auth!, user: { id, email: 'o@x.in', name: 'Asha' } as User },
  };
};

const row = (over: Partial<TeamDay['rows'][number]>): TeamDay['rows'][number] => ({
  employeeId: 'e1',
  name: 'Ravi',
  policyName: 'Crew',
  shiftHours: 9,
  isOffDay: false,
  status: null,
  overtimeHours: 0,
  notes: '',
  ...over,
});

const baseDay: TeamDay = {
  date: '2026-12-24',
  holiday: null,
  rows: [row({}), row({ employeeId: 'e2', name: 'Sunil', status: 'leave' })],
  counts: { present: 1, absent: 0, halfDay: 0, leave: 1, overtimeHours: 0 },
};

let saved: BulkAttendanceEntry[][] = [];

function useApi({ role = 'owner', fail = false, day = baseDay } = {}) {
  saved = [];
  server.use(
    http.get(apiUrl('/businesses'), () => ok([{ _id: 'biz-1', name: 'Patel Scaffold Co.' }])),
    http.get(apiUrl('/businesses/biz-1/members'), () =>
      ok([{ _id: 'm1', businessId: 'biz-1', userId: 'u1', email: 'o@x.in', name: 'Asha', role }])
    ),
    http.get(apiUrl('/businesses/biz-1/attendance/day'), () => ok(day)),
    http.get(apiUrl('/businesses/biz-1/attendance-requests/pending-count'), () => ok({ count: 2 })),
    http.get(apiUrl('/businesses/biz-1/attendance-requests'), () => ok([])),
    http.get(apiUrl('/businesses/biz-1/attendance/marks'), ({ request }) => {
      const url = new URL(request.url);
      return ok({
        from: url.searchParams.get('from'),
        to: url.searchParams.get('to'),
        days: [],
        holidays: [],
        weeklyOffs: [0],
      });
    }),
    http.put(apiUrl('/businesses/biz-1/attendance/bulk'), async ({ request }) => {
      const body = (await request.json()) as { entries: BulkAttendanceEntry[] };
      saved.push(body.entries);
      if (fail) {
        return HttpResponse.json(
          { success: false, error: { code: 'X', message: 'Server is down' } },
          { status: 500 }
        );
      }
      return ok({ saved: body.entries.length, deleted: 0 });
    })
  );
}

const renderPage = () =>
  renderWithProviders(<AttendancePage />, {
    preloadedState: asUser('u1'),
    route: '/attendance?date=2026-12-24',
  });

const ravi = () => screen.getByRole('group', { name: 'Ravi' });

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-12-24T06:00:00Z'));
});
afterEach(() => vi.useRealTimers());

describe('AttendancePage', () => {
  it('marks an employee absent and offers undo', async () => {
    useApi();
    const { user } = renderPage();
    await user.click(
      within(await screen.findByRole('group', { name: 'Ravi' })).getByRole('button', {
        name: 'Absent',
      })
    );
    await screen.findByText('Ravi marked absent');
    expect(saved[0]).toEqual([{ employeeId: 'e1', date: '2026-12-24', status: 'absent' }]);
    expect(within(ravi()).getByRole('button', { name: 'Absent' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(screen.getByRole('button', { name: 'Undo' })).toBeInTheDocument();
  });

  it('undo restores the previous mark', async () => {
    useApi();
    const { user } = renderPage();
    const sunil = await screen.findByRole('group', { name: 'Sunil' });
    await user.click(within(sunil).getByRole('button', { name: 'Absent' }));
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(saved).toHaveLength(2));
    expect(saved[1]).toEqual([
      { employeeId: 'e2', date: '2026-12-24', status: 'leave', overtimeHours: 0, notes: '' },
    ]);
  });

  it('a failed save puts the row back and shows the error', async () => {
    useApi({ fail: true });
    const { user } = renderPage();
    await user.click(
      within(await screen.findByRole('group', { name: 'Ravi' })).getByRole('button', {
        name: 'Absent',
      })
    );
    expect(await screen.findByText('Server is down')).toBeInTheDocument();
    await waitFor(() =>
      expect(within(ravi()).getByRole('button', { name: 'Absent' })).toHaveAttribute(
        'aria-pressed',
        'false'
      )
    );
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument();
  });

  it('saves overtime from the sheet', async () => {
    useApi();
    const { user } = renderPage();
    await user.click(await screen.findByRole('button', { name: 'More for Ravi' }));
    await user.click(screen.getByRole('button', { name: '3h' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]).toEqual([
      { employeeId: 'e1', date: '2026-12-24', status: 'present', overtimeHours: 3, notes: '' },
    ]);
    expect(await within(ravi()).findByText('3h')).toBeInTheDocument();
  });

  it('mark all present clears every mark after confirm', async () => {
    useApi();
    const { user } = renderPage();
    await screen.findByRole('group', { name: 'Ravi' });
    await user.click(screen.getByRole('button', { name: 'Mark all present' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Clear every mark for Thu 24 Dec?');
    await user.click(within(dialog).getByRole('button', { name: 'Clear marks' }));
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]).toEqual([{ employeeId: 'e2', date: '2026-12-24', status: null }]);
  });

  it('mark all present keeps work on an off day', async () => {
    useApi({
      day: {
        ...baseDay,
        rows: [
          row({ status: 'absent' }),
          row({ employeeId: 'e2', name: 'Sunil', isOffDay: true, status: 'present' }),
        ],
      },
    });
    const { user } = renderPage();
    await screen.findByRole('group', { name: 'Ravi' });
    await user.click(screen.getByRole('button', { name: 'Mark all present' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Work on off days stays.');
    await user.click(within(dialog).getByRole('button', { name: 'Clear marks' }));
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]).toEqual([{ employeeId: 'e1', date: '2026-12-24', status: null }]);
  });

  it('mark all present is off when nothing is marked', async () => {
    useApi({ day: { ...baseDay, rows: [row({})] } });
    renderPage();
    await screen.findByRole('group', { name: 'Ravi' });
    expect(screen.getByRole('button', { name: 'Mark all present' })).toBeDisabled();
  });

  it('counts update after a change', async () => {
    useApi();
    const { user } = renderPage();
    const counts = await screen.findByRole('list', { name: 'Day totals' });
    expect(counts).toHaveTextContent('Present 1');
    await user.click(within(ravi()).getByRole('button', { name: 'Absent' }));
    await waitFor(() => expect(counts).toHaveTextContent('Present 0'));
    expect(counts).toHaveTextContent('Absent 1');
  });

  it('names the holiday', async () => {
    useApi({ day: { ...baseDay, holiday: 'Christmas' } });
    renderPage();
    expect(await screen.findByText('Holiday: Christmas')).toBeInTheDocument();
  });

  it('the Requests tab shows the pending count and opens the requests', async () => {
    useApi();
    const { user } = renderPage();
    const tab = await screen.findByRole('tab', { name: 'Requests 2' });
    await user.click(tab);
    expect(await screen.findByText('No pending requests')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Ravi' })).toBeNull();
  });

  it('?tab=requests opens on the requests', async () => {
    useApi();
    renderWithProviders(<AttendancePage />, {
      preloadedState: asUser('u1'),
      route: '/attendance?tab=requests',
    });
    expect(await screen.findByText('No pending requests')).toBeInTheDocument();
  });

  it('staff see no attendance', async () => {
    useApi({ role: 'staff' });
    renderPage();
    expect(await screen.findByText("You don't have access to attendance")).toBeInTheDocument();
  });
});

describe('AttendancePage on a desktop', () => {
  const monthView = (employeeId: string) => ({
    month: 12,
    year: 2026,
    breakdown: {
      month: 12,
      year: 2026,
      workingDays: 26,
      effectiveDays: 20,
      overtimeHours: 0,
      sundaysWorked: 0,
      salaryType: 'monthly',
      monthlySalary: 26000,
      dailyRate: 0,
      overtimeRatePerHour: 0,
      baseSalary: 20000,
      overtimePay: 0,
      totalPay: employeeId === 'e1' ? 20000 : 15000,
      workedDays: 20,
    },
    days: [],
  });

  beforeEach(() => {
    vi.stubGlobal(
      'matchMedia',
      (query: string) =>
        ({
          matches: query === '(min-width: 1024px)',
          media: query,
          addEventListener: () => {},
          removeEventListener: () => {},
        }) as unknown as MediaQueryList
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  function useDesktopApi() {
    useApi();
    server.use(
      http.get(apiUrl('/businesses/biz-1/employees/:id/attendance/month'), ({ params }) =>
        ok(monthView(String(params.id)))
      )
    );
  }

  it("shows the first employee's month, and arrow down moves to the next", async () => {
    useDesktopApi();
    const { user } = renderPage();
    const totals = await screen.findByRole('list', { name: 'Month totals' });
    expect(totals).toHaveTextContent('Due ₹20,000');
    within(ravi()).getByRole('button', { name: 'Absent' }).focus();
    await user.keyboard('{ArrowDown}');
    await waitFor(() =>
      expect(screen.getByRole('list', { name: 'Month totals' })).toHaveTextContent('Due ₹15,000')
    );
    expect(screen.getByRole('listitem', { current: true })).toHaveTextContent('Sunil');
  });

  it('opens the month of the selected day', async () => {
    useDesktopApi();
    const months: string[] = [];
    server.use(
      http.get(
        apiUrl('/businesses/biz-1/employees/:id/attendance/month'),
        ({ params, request }) => {
          months.push(new URL(request.url).searchParams.get('month')!);
          return ok(monthView(String(params.id)));
        }
      )
    );
    renderWithProviders(<AttendancePage />, {
      preloadedState: asUser('u1'),
      route: '/attendance?date=2026-11-10',
    });
    await screen.findByRole('list', { name: 'Month totals' });
    expect(months).toEqual(['11']);
    expect(screen.getByText('November 2026')).toBeInTheDocument();
  });

  it('tabbing into a row shows that employee', async () => {
    useDesktopApi();
    const { user } = renderPage();
    await screen.findByRole('list', { name: 'Month totals' });
    within(screen.getByRole('group', { name: 'Sunil' }))
      .getByRole('button', { name: 'Absent' })
      .focus();
    await waitFor(() =>
      expect(screen.getByRole('listitem', { current: true })).toHaveTextContent('Sunil')
    );
    await user.keyboard('a');
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0][0]).toMatchObject({ employeeId: 'e2' });
  });

  it('A marks the selected employee absent', async () => {
    useDesktopApi();
    const { user } = renderPage();
    await screen.findByRole('list', { name: 'Month totals' });
    within(ravi()).getByRole('button', { name: 'Present' }).focus();
    await user.keyboard('a');
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]).toEqual([{ employeeId: 'e1', date: '2026-12-24', status: 'absent' }]);
  });

  it('3 sets three hours of overtime', async () => {
    useDesktopApi();
    const { user } = renderPage();
    await screen.findByRole('list', { name: 'Month totals' });
    within(ravi()).getByRole('button', { name: 'Present' }).focus();
    await user.keyboard('3');
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]).toEqual([
      { employeeId: 'e1', date: '2026-12-24', status: 'present', overtimeHours: 3 },
    ]);
  });

  it('keys do nothing while typing a note', async () => {
    useDesktopApi();
    const { user } = renderPage();
    await screen.findByRole('list', { name: 'Month totals' });
    await user.click(screen.getByRole('button', { name: 'More for Ravi' }));
    await user.type(screen.getByLabelText('Note'), 'a3');
    expect(saved).toHaveLength(0);
  });
});
