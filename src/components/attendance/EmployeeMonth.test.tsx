import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http } from 'msw';
import { EmployeeMonth } from './EmployeeMonth';
import { renderWithProviders, signedIn } from '../../test/render';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';
import { monthKeys } from '../../utils/istDay';
import type {
  BulkAttendanceEntry,
  EmployeeMonthView,
  MonthDay,
  SalaryBreakdown,
} from '../../types';

const breakdown = {
  month: 12,
  year: 2026,
  workingDays: 26,
  effectiveDays: 20,
  overtimeHours: 5,
  sundaysWorked: 1,
  salaryType: 'monthly',
  monthlySalary: 26000,
  dailyRate: 0,
  overtimeRatePerHour: 100,
  baseSalary: 20000,
  overtimePay: 500,
  totalPay: 21500,
  policyName: 'Crew',
  shiftHours: 9,
  workedDays: 19,
  offDaysWorked: 1,
  offDayPay: 1000,
  paidLeaveDays: 1,
  unpaidLeaveDays: 1,
  absentDays: 1,
} as SalaryBreakdown;

const special: Record<string, Partial<MonthDay>> = {
  '2026-12-06': { isOffDay: true, status: 'present' },
  '2026-12-08': { status: 'leave', paidLeave: true },
  '2026-12-09': { status: 'leave', paidLeave: false },
  '2026-12-10': { status: 'absent' },
  '2026-12-11': { status: 'present', overtimeHours: 3 },
  '2026-12-16': { pendingRequestId: 'r1' },
  '2026-12-25': { isOffDay: true, holiday: 'Christmas', isFuture: true },
};

const view: EmployeeMonthView = {
  month: 12,
  year: 2026,
  breakdown,
  days: monthKeys(2026, 12).map(date => ({
    date,
    status: null,
    isOffDay: ['2026-12-13', '2026-12-20', '2026-12-27'].includes(date),
    holiday: null,
    isFuture: date > '2026-12-24',
    overtimeHours: 0,
    notes: '',
    ...special[date],
  })),
};

let saved: BulkAttendanceEntry[][] = [];

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-12-24T06:00:00Z'));
  saved = [];
  server.use(
    http.get(apiUrl('/businesses'), () => ok([{ _id: 'biz-1', name: 'B' }])),
    http.get(apiUrl('/businesses/biz-1/employees/e1/attendance/month'), () => ok(view)),
    http.put(apiUrl('/businesses/biz-1/attendance/bulk'), async ({ request }) => {
      const body = (await request.json()) as { entries: BulkAttendanceEntry[] };
      saved.push(body.entries);
      return ok({ saved: body.entries.length, deleted: 0 });
    })
  );
});
afterEach(() => vi.useRealTimers());

const renderMonth = () =>
  renderWithProviders(<EmployeeMonth employeeId="e1" employeeName="Ravi" />, {
    preloadedState: signedIn(),
  });

const day = (name: RegExp) => screen.getByRole('button', { name });

describe('EmployeeMonth', () => {
  it('marks a day with a pending request', async () => {
    renderMonth();
    const cell = await screen.findByRole('button', { name: 'Wed 16 Dec, request pending' });
    expect(cell).toHaveAttribute('data-pending', 'true');
    expect(day(/^Thu 17 Dec/)).not.toHaveAttribute('data-pending');
  });

  it('shows paid and unpaid leave tags', async () => {
    renderMonth();
    expect(
      await screen.findByRole('button', { name: 'Tue 8 Dec, leave (paid)' })
    ).toBeInTheDocument();
    expect(day(/^Wed 9 Dec/)).toHaveAccessibleName('Wed 9 Dec, leave (unpaid)');
    expect(day(/^Thu 10 Dec/)).toHaveAccessibleName('Thu 10 Dec, absent');
    expect(day(/^Fri 11 Dec/)).toHaveAccessibleName('Fri 11 Dec, present, 3h overtime');
  });

  it('marks off days worked and names holidays', async () => {
    renderMonth();
    expect(
      await screen.findByRole('button', { name: 'Sun 6 Dec, off day worked' })
    ).toBeInTheDocument();
    expect(day(/^Sun 13 Dec/)).toHaveAccessibleName('Sun 13 Dec, off');
    expect(screen.getByText('Christmas', { exact: false })).toBeInTheDocument();
  });

  it('shows the stats and the breakdown', async () => {
    renderMonth();
    const stats = await screen.findByRole('list', { name: 'Month totals' });
    expect(stats).toHaveTextContent('Worked 19');
    expect(stats).toHaveTextContent('Overtime 5h');
    expect(stats).toHaveTextContent('Due ₹21,500');
    expect(screen.getByRole('table', { name: 'Salary breakdown' })).toBeInTheDocument();
  });

  it('taps a day and saves from the sheet', async () => {
    const { user } = renderMonth();
    await user.click(await screen.findByRole('button', { name: /^Mon 14 Dec/ }));
    await user.click(screen.getByRole('radio', { name: 'Absent' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]).toEqual([
      { employeeId: 'e1', date: '2026-12-14', status: 'absent', overtimeHours: 0, notes: '' },
    ]);
  });

  it('long-press selects days and sets them absent in one call', async () => {
    const { user } = renderMonth();
    const first = await screen.findByRole('button', { name: /^Mon 14 Dec/ });
    fireEvent.pointerDown(first);
    act(() => vi.advanceTimersByTime(600));
    fireEvent.pointerUp(first);
    await user.click(day(/^Tue 15 Dec/));
    await user.click(day(/^Wed 16 Dec/));
    const bar = screen.getByRole('region', { name: 'Bulk actions' });
    expect(bar).toHaveTextContent('3 days selected');
    await user.click(within(bar).getByRole('button', { name: 'Absent' }));
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0].map(e => [e.date, e.status])).toEqual([
      ['2026-12-14', 'absent'],
      ['2026-12-15', 'absent'],
      ['2026-12-16', 'absent'],
    ]);
    expect(screen.queryByRole('region', { name: 'Bulk actions' })).not.toBeInTheDocument();
  });

  it('shift-click starts a selection on desktop', async () => {
    const { user } = renderMonth();
    await screen.findByRole('button', { name: /^Mon 14 Dec/ });
    await user.keyboard('{Shift>}');
    await user.click(day(/^Mon 14 Dec/));
    await user.keyboard('{/Shift}');
    expect(screen.getByRole('region', { name: 'Bulk actions' })).toHaveTextContent(
      '1 day selected'
    );
  });

  it('future days are muted but can be marked, e.g. planned leave', async () => {
    const { user } = renderMonth();
    await user.click(await screen.findByRole('button', { name: /^Mon 28 Dec/ }));
    await user.click(screen.getByRole('radio', { name: 'Leave' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0][0]).toMatchObject({ date: '2026-12-28', status: 'leave' });
  });
});
