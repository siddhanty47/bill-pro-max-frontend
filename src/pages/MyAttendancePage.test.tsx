import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { MyAttendancePage } from './MyAttendancePage';
import { renderWithProviders, signedIn } from '../test/render';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';
import { monthKeys } from '../utils/istDay';
import type { AttendanceRequestView, MyAttendance, SalaryBreakdown } from '../types';

const breakdown = {
  month: 12,
  year: 2026,
  totalPay: 18000,
  workedDays: 20,
  overtimeHours: 2,
  leaveBalance: { allowance: 12, used: 3, left: 9 },
} as unknown as SalaryBreakdown;

const request = (over: Partial<AttendanceRequestView> = {}): AttendanceRequestView => ({
  _id: 'r1',
  businessId: 'biz-1',
  employeeId: 'e1',
  employeeName: 'Ravi',
  requestedBy: 'u1',
  requesterRole: 'employee',
  from: '2026-12-29',
  to: '2026-12-30',
  status: 'leave',
  reason: 'Village fair',
  state: 'pending',
  createdAt: '2026-12-20T05:00:00.000Z',
  updatedAt: '2026-12-20T05:00:00.000Z',
  canDecide: false,
  canCancel: true,
  ...over,
});

const mine = (requests: AttendanceRequestView[] = [request()]): MyAttendance => ({
  employee: { _id: 'e1', name: 'Ravi' },
  view: {
    month: 12,
    year: 2026,
    breakdown,
    days: monthKeys(2026, 12).map(date => ({
      date,
      status: date === '2026-12-10' ? 'absent' : null,
      isOffDay: false,
      holiday: null,
      isFuture: date > '2026-12-24',
      overtimeHours: 0,
      notes: '',
      pendingRequestId: date === '2026-12-29' || date === '2026-12-30' ? 'r1' : undefined,
    })),
  },
  requests,
});

function useApi(opts: { linked?: boolean; createError?: string } = {}) {
  const posts: { url: string; body: unknown }[] = [];
  server.use(
    http.get(apiUrl('/businesses'), () => ok([{ _id: 'biz-1', name: 'B' }])),
    http.get(apiUrl('/businesses/biz-1/my-attendance'), () =>
      opts.linked === false
        ? HttpResponse.json(
            { success: false, error: { code: 'NOT_FOUND', message: 'Linked employee not found' } },
            { status: 404 }
          )
        : ok(mine())
    ),
    http.post(apiUrl('/businesses/biz-1/attendance-requests'), async ({ request: req }) => {
      const body = await req.json();
      posts.push({ url: 'create', body });
      if (opts.createError) {
        return HttpResponse.json(
          { success: false, error: { code: 'VALIDATION_ERROR', message: opts.createError } },
          { status: 400 }
        );
      }
      return HttpResponse.json({ success: true, data: { _id: 'r2' } }, { status: 201 });
    }),
    http.post(apiUrl('/businesses/biz-1/attendance-requests/:id/cancel'), ({ params }) => {
      posts.push({ url: `${String(params.id)}/cancel`, body: null });
      return ok({ _id: params.id, state: 'cancelled' });
    })
  );
  return posts;
}

const render = () =>
  renderWithProviders(<MyAttendancePage />, {
    preloadedState: signedIn(),
    route: '/my-attendance',
  });

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-12-24T06:00:00Z'));
});
afterEach(() => vi.useRealTimers());

describe('MyAttendancePage', () => {
  it('shows my month and requests', async () => {
    useApi();
    render();
    expect(await screen.findByRole('heading', { name: 'My attendance', level: 1 })).toBeVisible();
    expect(
      await screen.findByText(
        (_, el) => el?.tagName === 'P' && el.textContent === 'Leave left: 9 of 12'
      )
    ).toBeVisible();
    expect(screen.getByRole('listitem', { name: 'Thu 10 Dec, absent' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Thu 10 Dec/ })).toBeNull();
    const item = screen.getByRole('article', { name: 'Ravi' });
    expect(within(item).getByText('Village fair')).toBeVisible();
  });

  it('asks for leave ahead', async () => {
    const posts = useApi();
    const { user } = render();
    await user.click(await screen.findByRole('button', { name: 'Request' }));
    const sheet = await screen.findByRole('dialog', { name: 'New request' });
    await user.clear(within(sheet).getByLabelText('From'));
    await user.type(within(sheet).getByLabelText('From'), '2027-01-05');
    await user.clear(within(sheet).getByLabelText('To'));
    await user.type(within(sheet).getByLabelText('To'), '2027-01-06');
    await user.type(within(sheet).getByLabelText(/^reason/i), 'Wedding');
    await user.click(within(sheet).getByRole('button', { name: 'Send request' }));
    await waitFor(() =>
      expect(posts).toEqual([
        {
          url: 'create',
          body: { from: '2027-01-05', to: '2027-01-06', status: 'leave', reason: 'Wedding' },
        },
      ])
    );
    expect(await screen.findByText('Request sent')).toBeVisible();
  });

  it('future dates offer only leave; one past present day offers overtime', async () => {
    useApi();
    const { user } = render();
    await user.click(await screen.findByRole('button', { name: 'Request' }));
    const sheet = await screen.findByRole('dialog', { name: 'New request' });
    // Opens on today with leave: every mark, but overtime only once present is picked
    expect(within(sheet).getByRole('radio', { name: 'Absent' })).toBeInTheDocument();
    expect(within(sheet).queryByLabelText('Overtime hours')).toBeNull();
    await user.click(within(sheet).getByRole('radio', { name: 'Absent' }));
    expect(within(sheet).queryByLabelText('Overtime hours')).toBeNull();
    await user.click(within(sheet).getByRole('radio', { name: 'Present' }));
    expect(within(sheet).getByLabelText('Overtime hours')).toBeInTheDocument();
    await user.clear(within(sheet).getByLabelText('From'));
    await user.type(within(sheet).getByLabelText('From'), '2026-12-28');
    await user.clear(within(sheet).getByLabelText('To'));
    await user.type(within(sheet).getByLabelText('To'), '2026-12-28');
    expect(within(sheet).queryByRole('radio', { name: 'Absent' })).toBeNull();
    expect(within(sheet).getByRole('radio', { name: 'Leave' })).toBeChecked();
    expect(within(sheet).queryByLabelText('Overtime hours')).toBeNull();
  });

  it('server window message shows on the form', async () => {
    useApi({ createError: 'Pick dates up to 3 months back' });
    const { user } = render();
    await user.click(await screen.findByRole('button', { name: 'Request' }));
    const sheet = await screen.findByRole('dialog', { name: 'New request' });
    await user.type(within(sheet).getByLabelText(/^reason/i), 'Old');
    await user.click(within(sheet).getByRole('button', { name: 'Send request' }));
    expect(await within(sheet).findByText('Pick dates up to 3 months back')).toBeVisible();
  });

  it('needs a reason', async () => {
    const posts = useApi();
    const { user } = render();
    await user.click(await screen.findByRole('button', { name: 'Request' }));
    const sheet = await screen.findByRole('dialog', { name: 'New request' });
    await user.click(within(sheet).getByRole('button', { name: 'Send request' }));
    expect(await within(sheet).findByText('Add a reason')).toBeVisible();
    expect(posts).toEqual([]);
  });

  it('cancels a pending request', async () => {
    const posts = useApi();
    const { user } = render();
    const item = await screen.findByRole('article', { name: 'Ravi' });
    await user.click(within(item).getByRole('button', { name: 'Cancel request' }));
    await waitFor(() => expect(posts).toEqual([{ url: 'r1/cancel', body: null }]));
  });

  it('not linked → empty state', async () => {
    useApi({ linked: false });
    render();
    expect(await screen.findByText("Your login isn't linked to an employee yet")).toBeVisible();
  });
});
