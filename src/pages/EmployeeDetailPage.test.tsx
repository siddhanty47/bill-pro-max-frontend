import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { Route, Routes } from 'react-router-dom';
import { EmployeeDetailPage } from './EmployeeDetailPage';
import { renderWithProviders, signedIn } from '../test/render';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';
import type { Employee } from '../types';

const BASE = '/businesses/biz-1/employees/e1';

const makeEmployee = (over: Partial<Employee> = {}): Employee =>
  ({
    _id: 'e1',
    businessId: 'biz-1',
    name: 'Kiran Patel',
    phone: '9820041275',
    type: 'worker',
    designation: 'Rigger',
    address: '4 Dock Road',
    joiningDate: '2025-03-05T00:00:00.000Z',
    salaryType: 'monthly',
    monthlySalary: 25000,
    overtimeRatePerHour: 150,
    emergencyContact: { name: 'Asha', phone: '9000011111' },
    notes: 'Night shifts only',
    isActive: true,
    createdAt: '2025-03-01T08:30:00.000Z',
    updatedAt: '2025-04-02T08:30:00.000Z',
    ...over,
  }) as Employee;

const salary = {
  month: 11,
  year: 2026,
  workingDays: 26,
  effectiveDays: 22,
  overtimeHours: 4,
  sundaysWorked: 1,
  salaryType: 'monthly',
  monthlySalary: 25000,
  dailyRate: 0,
  overtimeRatePerHour: 150,
  baseSalary: 21154,
  overtimePay: 600,
  totalPay: 21754,
};

function useApi(employee: Employee = makeEmployee()) {
  const salaryMonths: string[] = [];
  server.use(
    http.get(apiUrl('/businesses'), () => ok([])),
    http.get(apiUrl(BASE), () => ok(employee)),
    http.get(apiUrl(`${BASE}/attendance`), () => ok([])),
    http.get(apiUrl(`${BASE}/attendance/summary`), () => ok(null)),
    http.get(apiUrl(`${BASE}/attendance/month`), ({ request }) => {
      const u = new URL(request.url);
      const month = Number(u.searchParams.get('month'));
      const year = Number(u.searchParams.get('year'));
      return ok({
        month,
        year,
        breakdown: { ...salary, month, year },
        days: [
          {
            date: `${year}-${String(month).padStart(2, '0')}-01`,
            status: 'absent',
            isOffDay: false,
            holiday: null,
            isFuture: false,
            overtimeHours: 0,
            notes: '',
          },
        ],
      });
    }),
    http.get(apiUrl('/businesses/biz-1/accounts'), () => ok([])),
    http.get(apiUrl(`${BASE}/salary`), ({ request }) =>
      ok({
        month: new URL(request.url).searchParams.get('month'),
        earned: 21754,
        carriedIn: 0,
        paid: 0,
        due: 21754,
        carriedOut: 0,
        status: 'due',
        payments: [],
      })
    ),
    http.get(apiUrl(`${BASE}/attendance/salary-breakdown`), ({ request }) => {
      const u = new URL(request.url);
      salaryMonths.push(`${u.searchParams.get('year')}-${u.searchParams.get('month')}`);
      return ok(salary);
    })
  );
  return salaryMonths;
}

function capture(method: 'patch' | 'delete') {
  const bodies: unknown[] = [];
  server.use(
    http[method](apiUrl(BASE), async ({ request }) => {
      bodies.push(method === 'patch' ? await request.json() : null);
      return ok(makeEmployee());
    })
  );
  return bodies;
}

function renderPage(route = '/team/employees/e1') {
  return renderWithProviders(
    <Routes>
      <Route path="/team/employees/:employeeId" element={<EmployeeDetailPage />} />
      <Route path="/team/employees" element={<div>employee list</div>} />
    </Routes>,
    { preloadedState: signedIn(), route }
  );
}

const section = (title: string) => screen.getByRole('heading', { name: title }).closest('section')!;

afterEach(() => vi.restoreAllMocks());

describe('EmployeeDetailPage', () => {
  it('shows a spinner then the error', async () => {
    useApi();
    server.use(
      http.get(apiUrl(BASE), () =>
        HttpResponse.json(
          { success: false, error: { message: 'No such employee' } },
          { status: 404 }
        )
      )
    );
    renderPage();
    expect(screen.getByText('Loading employee…')).toBeInTheDocument();
    expect(await screen.findByText(/No such employee/)).toBeInTheDocument();
  });

  it('renders header, one status chip, tabs, summary and record info', async () => {
    useApi();
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Kiran Patel', level: 1 })).toBeVisible();
    expect(screen.getAllByText('Active')).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Back to Employees' })).toHaveAttribute(
      'href',
      '/team'
    );
    expect(screen.getAllByRole('tab').map(t => t.textContent)).toEqual([
      'Overview',
      'Attendance',
      'Salary',
      'History',
    ]);
    const strip = screen.getByLabelText('Kiran Patel summary');
    expect(within(strip).getByText('Rigger')).toBeVisible();
    expect(within(strip).getByRole('link', { name: '9820041275' })).toHaveAttribute(
      'href',
      'tel:9820041275'
    );
    expect(within(strip).getByText('₹25,000').parentElement).toHaveTextContent('₹25,000 / month');
    expect(await within(strip).findByText('22')).toHaveClass('mono');
    const info = section('Record info');
    expect(within(info).getByText('Worker')).toBeVisible();
    expect(within(info).getByText('1 Mar 2025')).toBeVisible();
    expect(within(info).getByText('2 Apr 2025')).toBeVisible();
  });

  it('renders contact, salary and notes read only with mono numbers and plain units', async () => {
    useApi();
    renderPage();
    await screen.findByRole('heading', { name: 'Kiran Patel', level: 1 });
    const basic = section('Basic information');
    expect(within(basic).getByText('9820041275')).toHaveClass('mono');
    expect(within(basic).getByText('5 Mar 2025')).toBeVisible();
    expect(within(basic).queryByRole('button')).not.toBeInTheDocument();
    const salaryCard = section('Salary details');
    const monthly = within(salaryCard).getByText('₹25,000');
    expect(monthly).toHaveClass('mono');
    expect(monthly.parentElement).toHaveTextContent('₹25,000 / month');
    expect(within(salaryCard).getByText('₹150')).toHaveClass('mono');
    expect(within(salaryCard).queryByText('Daily rate')).not.toBeInTheDocument();
    expect(screen.getByText('Night shifts only')).toBeVisible();
    expect(within(section('Emergency contact')).getByText('Asha')).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'Vehicle details' })).not.toBeInTheDocument();
  });

  it('shows the daily rate, vehicle details and placeholders', async () => {
    useApi(
      makeEmployee({
        type: 'transporter',
        details: { vehicleNumber: 'MH12AB1234' },
        salaryType: 'daily',
        dailyRate: 850,
        monthlySalary: undefined,
        overtimeRatePerHour: undefined,
        phone: undefined,
        notes: undefined,
        emergencyContact: undefined,
        joiningDate: undefined,
      })
    );
    renderPage();
    await screen.findByRole('heading', { name: 'Kiran Patel', level: 1 });
    expect(within(section('Salary details')).getByText('₹850')).toHaveClass('mono');
    expect(within(section('Salary details')).queryByText('Monthly salary')).not.toBeInTheDocument();
    expect(within(section('Vehicle details')).getByText('MH12AB1234')).toBeVisible();
    expect(within(section('Basic information')).getAllByText('Not added').length).toBeGreaterThan(
      1
    );
  });

  it('shows the linked login by member name', async () => {
    useApi(makeEmployee({ memberUserId: 'u-kiran' }));
    server.use(
      http.get(apiUrl('/businesses/biz-1/members'), () =>
        ok([
          {
            _id: 'm1',
            businessId: 'biz-1',
            userId: 'u-kiran',
            email: 'k@x.in',
            name: 'Kiran P',
            role: 'employee',
            joinedAt: '2026-01-01',
          },
        ])
      )
    );
    renderPage();
    await screen.findByRole('heading', { name: 'Kiran Patel', level: 1 });
    expect(await within(section('Basic information')).findByText('Kiran P')).toBeVisible();
  });

  it('shows an inactive employee with Edit but no delete', async () => {
    useApi(makeEmployee({ isActive: false }));
    renderPage();
    expect(await screen.findByText('Inactive')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Edit' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'More actions' })).not.toBeInTheDocument();
  });

  it('Edit opens the form in a dialog and saves it', async () => {
    useApi();
    const bodies = capture('patch');
    const { user } = renderPage();
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit employee' });
    const designation = within(dialog).getByLabelText('Designation');
    await user.clear(designation);
    await user.type(designation, 'Foreman');
    const salaryInput = within(dialog).getByLabelText('Monthly salary');
    expect(salaryInput).toHaveAttribute('inputmode', 'decimal');
    await user.clear(salaryInput);
    await user.type(salaryInput, '27000');
    await user.click(within(dialog).getByRole('button', { name: 'Save employee' }));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toMatchObject({
      designation: 'Foreman',
      monthlySalary: 27000,
      emergencyContact: { name: 'Asha', phone: '9000011111' },
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('Employee saved')).toBeInTheDocument();
  });

  it('clearing a text field sends it empty', async () => {
    useApi();
    const bodies = capture('patch');
    const { user } = renderPage();
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit employee' });
    await user.clear(within(dialog).getByLabelText('Designation'));
    await user.click(within(dialog).getByRole('button', { name: 'Save employee' }));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toMatchObject({ designation: '' });
  });

  it('deletes after confirmation and returns to the list', async () => {
    useApi();
    const bodies = capture('delete');
    const { user } = renderPage();
    await user.click(await screen.findByRole('button', { name: 'More actions' }));
    expect(screen.getByRole('menuitem', { name: 'Delete employee' })).toHaveClass('danger');
    await user.click(screen.getByRole('menuitem', { name: 'Delete employee' }));
    const confirm = await screen.findByRole('dialog', { name: 'Delete employee?' });
    expect(confirm).toHaveTextContent('Kiran Patel will be deactivated.');
    await user.click(within(confirm).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(await screen.findByText('employee list')).toBeInTheDocument();
  });

  it('does not delete when the confirmation is cancelled', async () => {
    useApi();
    const bodies = capture('delete');
    const { user } = renderPage();
    await user.click(await screen.findByRole('button', { name: 'More actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete employee' }));
    const confirm = await screen.findByRole('dialog', { name: 'Delete employee?' });
    await user.click(within(confirm).getByRole('button', { name: 'Cancel' }));
    expect(bodies).toEqual([]);
  });

  it('shows the error when deleting fails', async () => {
    useApi();
    server.use(
      http.delete(apiUrl(BASE), () =>
        HttpResponse.json({ success: false, error: { message: 'Has open work' } }, { status: 400 })
      )
    );
    const { user } = renderPage();
    await user.click(await screen.findByRole('button', { name: 'More actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete employee' }));
    const confirm = await screen.findByRole('dialog', { name: 'Delete employee?' });
    await user.click(within(confirm).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText(/Has open work/)).toBeInTheDocument();
  });

  it('shows the month calendar on the Attendance tab and pays from it', async () => {
    useApi();
    const { user } = renderPage();
    await user.click(await screen.findByRole('tab', { name: 'Attendance' }));
    expect(await screen.findByRole('list', { name: 'Month totals' })).toHaveTextContent(
      'Due ₹21,754'
    );
    expect(screen.getByRole('button', { name: /, absent$/ })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Pay salary' }));
    expect(await screen.findByRole('tab', { name: 'Salary', selected: true })).toBeVisible();
  });

  it('loads this month once for the summary, reuses it on the Salary tab and pages months', async () => {
    const months = useApi();
    const { user } = renderPage();
    const tab = await screen.findByRole('tab', { name: 'Salary' });
    await screen.findByRole('heading', { name: 'Basic information' });
    await waitFor(() => expect(months).toHaveLength(1));
    await user.click(tab);
    const table = await screen.findByRole('table', { name: 'Salary breakdown' });
    expect(months).toHaveLength(1);
    const row = (label: RegExp) => within(table).getByText(label).closest('tr')!;
    expect(within(row(/^Base salary/)).getByText('₹21,154')).toHaveClass('mono');
    expect(row(/^Base salary/)).toHaveTextContent('Base salary (22/26 × ₹25,000)');
    expect(row(/^Overtime/)).toHaveTextContent('Overtime (4h × ₹150)');
    expect(within(row(/^Total pay/)).getByText('₹21,754')).toBeVisible();
    const attendance = section('Attendance');
    expect(within(attendance).getByText('26')).toHaveClass('mono');

    await user.click(screen.getByRole('button', { name: 'Previous month' }));
    await waitFor(() => expect(months).toHaveLength(2));
    expect(months[1]).not.toBe(months[0]);
    // Back to the current month is served from the cache
    await user.click(screen.getByRole('button', { name: 'Next month' }));
    expect(months).toHaveLength(2);
  });

  it('wraps the salary month over the year boundary', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-01-10T10:00:00'));
    const months = useApi();
    const { user } = renderPage();
    await user.click(await screen.findByRole('tab', { name: 'Salary' }));
    await screen.findByRole('table', { name: 'Salary breakdown' });
    await user.click(screen.getByRole('button', { name: 'Previous month' }));
    await waitFor(() => expect(months).toContain('2025-12'));
    // January is cached; February is in the future, so Next is then disabled
    await user.click(screen.getByRole('button', { name: 'Next month' }));
    await user.click(screen.getByRole('button', { name: 'Next month' }));
    await waitFor(() => expect(months).toContain('2026-2'));
    expect(screen.getByRole('button', { name: 'Next month' })).toBeDisabled();
    vi.useRealTimers();
  });

  it('prompts to set a salary type when there is none', async () => {
    useApi(makeEmployee({ salaryType: undefined }));
    const { user } = renderPage();
    await user.click(await screen.findByRole('tab', { name: 'Salary' }));
    expect(
      await screen.findByText('Set a salary type with Edit to see the breakdown')
    ).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Pay salary' })).not.toBeInTheDocument();
    // Payments already made stay listed so they can still be corrected
    expect(await screen.findByRole('heading', { name: /^Salary payments/ })).toBeVisible();
  });

  it('shows the month status and Pay salary under the breakdown for the month shown', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-20T10:00:00'));
    useApi();
    const { user } = renderPage();
    await user.click(await screen.findByRole('tab', { name: 'Salary' }));
    expect(await screen.findByRole('button', { name: 'Pay salary' })).toBeEnabled();
    expect(screen.getByRole('heading', { name: 'Salary status' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Pay salary' }));
    expect(await screen.findByRole('dialog', { name: 'Pay salary · November 2026' })).toBeVisible();
    vi.useRealTimers();
  });

  it('opens the Salary tab on the month in the link', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2027-01-10T10:00:00'));
    const months = useApi();
    renderPage('/team/employees/e1?tab=salary&month=2026-11');
    expect(await screen.findByRole('tab', { name: 'Salary' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(await screen.findByText('November 2026')).toBeVisible();
    await waitFor(() => expect(months).toContain('2026-11'));
    vi.useRealTimers();
  });

  it('offers no pay buttons for an inactive employee', async () => {
    useApi(makeEmployee({ isActive: false }));
    const { user } = renderPage();
    await user.click(await screen.findByRole('tab', { name: 'Salary' }));
    await screen.findByRole('heading', { name: 'Salary status' });
    expect(screen.queryByRole('button', { name: 'Pay salary' })).not.toBeInTheDocument();
  });

  it('shows the pay policy breakdown with off days, paid leave and the leave balance', async () => {
    useApi(makeEmployee({ payPolicyId: 'p1' }));
    server.use(
      http.get(apiUrl('/businesses/biz-1/pay-policies'), () =>
        ok([
          {
            _id: 'p1',
            businessId: 'biz-1',
            name: 'Site labour',
            payType: 'monthly',
            shiftHours: 9,
            weeklyOffs: [0],
            overtime: { kind: 'hour_multiplier', value: 1.5 },
            offDayWork: { kind: 'day_multiplier', value: 1 },
            paidLeave: { per: 'year', days: 12, carryForward: false, carryCap: 0 },
            isDefault: true,
            isArchived: false,
            createdAt: '',
            updatedAt: '',
          },
        ])
      ),
      http.get(apiUrl(`${BASE}/attendance/salary-breakdown`), () =>
        ok({
          ...salary,
          workingDays: 22,
          effectiveDays: 23,
          sundaysWorked: 1,
          baseSalary: 25000,
          overtimePay: 200,
          totalPay: 26136.36,
          overtimeRatePerHour: 100,
          policyName: 'Site labour',
          shiftHours: 9,
          workedDays: 21,
          offDaysWorked: 1,
          offDayPay: 1136.36,
          paidLeaveDays: 1,
          unpaidLeaveDays: 0,
          absentDays: 0,
          holidays: 0,
          dayWage: 1136.36,
          hourlyWage: 126.26,
          overtimeKind: 'hour_multiplier',
          overtimeValue: 1.5,
          offDayKind: 'day_multiplier',
          offDayValue: 1,
          overtimeHours: 2,
          leaveBalance: { allowance: 12, used: 3, left: 9 },
        })
      )
    );
    const { user } = renderPage();
    const basic = await screen.findByRole('heading', { name: 'Basic information' });
    expect(basic).toBeInTheDocument();
    expect(await within(section('Salary details')).findByText('Site labour')).toBeVisible();
    expect(within(section('Salary details')).getByText('1.5 × hourly wage')).toBeVisible();
    await user.click(screen.getByRole('tab', { name: 'Salary' }));
    const table = await screen.findByRole('table', { name: 'Salary breakdown' });
    const row = (label: RegExp) => within(table).getByText(label).closest('tr')!;
    expect(row(/^Base/)).toHaveTextContent('Base (21 days worked + 1 paid leave of 22)');
    expect(row(/^Off days worked/)).toHaveTextContent('Off days worked (1 × ₹1,136.36)');
    expect(row(/^Overtime/)).toHaveTextContent('Overtime (2h × ₹100)');
    expect(within(row(/^Total pay/)).getByText('₹26,136.36')).toBeVisible();
    const attendance = section('Attendance');
    expect(within(attendance).getByText('Off days worked')).toBeVisible();
    expect(within(attendance).getByText('Leave left: 9 of 12')).toBeVisible();
  });

  it('uses the daily rate in the breakdown for daily employees', async () => {
    useApi(makeEmployee({ salaryType: 'daily', dailyRate: 850 }));
    server.use(
      http.get(apiUrl(`${BASE}/attendance/salary-breakdown`), () =>
        ok({ ...salary, salaryType: 'daily', dailyRate: 850 })
      )
    );
    const { user } = renderPage();
    await user.click(await screen.findByRole('tab', { name: 'Salary' }));
    const table = await screen.findByRole('table', { name: 'Salary breakdown' });
    expect(within(table).getByText('Base salary (22 × ₹850)')).toBeVisible();
  });

  it('loads the change history', async () => {
    useApi();
    let url = '';
    server.use(
      http.get(apiUrl('/businesses/biz-1/audit-logs/employee/e1'), ({ request }) => {
        url = request.url;
        return HttpResponse.json({
          success: true,
          data: [],
          pagination: { page: 1, pageSize: 15, total: 0, totalPages: 1 },
        });
      })
    );
    const { user } = renderPage();
    await user.click(await screen.findByRole('tab', { name: 'History' }));
    await waitFor(() => expect(url).toContain('/audit-logs/employee/e1'));
  });
});
