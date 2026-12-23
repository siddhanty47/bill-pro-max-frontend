import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { http } from 'msw';
import { EmployeeForm } from './EmployeeForm';
import { renderWithProviders, signedIn } from '../../test/render';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';
import type { Employee, PayPolicy } from '../../types';

const policy = (over: Partial<PayPolicy>): PayPolicy => ({
  _id: 'p1',
  businessId: 'biz-1',
  name: 'Site labour',
  payType: 'daily',
  shiftHours: 9,
  weeklyOffs: [0],
  overtime: { kind: 'hour_multiplier', value: 1.5 },
  offDayWork: { kind: 'day_multiplier', value: 2 },
  paidLeave: { per: 'year', days: 12, carryForward: false, carryCap: 0 },
  isDefault: true,
  isArchived: false,
  createdAt: '',
  updatedAt: '',
  ...over,
});

const policies = [
  policy({}),
  policy({
    _id: 'p2',
    name: 'Office',
    payType: 'monthly',
    isDefault: false,
    overtime: { kind: 'none', value: 0 },
    weeklyOffs: [0, 6],
  }),
];

function setup(initialData?: Employee) {
  server.use(http.get(apiUrl('/businesses/biz-1/pay-policies'), () => ok(policies)));
  const onSubmit = vi.fn().mockResolvedValue(undefined);
  const utils = renderWithProviders(
    <EmployeeForm initialData={initialData} onSubmit={onSubmit} onCancel={vi.fn()} />,
    { preloadedState: signedIn() }
  );
  return { ...utils, onSubmit };
}

describe('EmployeeForm with pay policies', () => {
  it('preselects the default policy and sends it with the day wage', async () => {
    const { user, onSubmit } = setup();
    const select = await screen.findByLabelText('Pay policy');
    expect(select).toHaveValue('p1');
    expect(screen.queryByLabelText(/salary type/i)).not.toBeInTheDocument();
    expect(screen.getByText('1.5 × hourly wage')).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^name/i, { selector: '#emp-name' }), 'Ramesh');
    await user.type(screen.getByLabelText('Daily wage (₹)'), '600');
    await user.click(screen.getByRole('button', { name: /^add employee$/i }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    const payload = onSubmit.mock.calls[0][0];
    expect(payload).toMatchObject({ name: 'Ramesh', payPolicyId: 'p1', dailyRate: 600 });
    expect(payload).not.toHaveProperty('salaryType');
    expect(payload).not.toHaveProperty('overtimeRatePerHour');
    expect(payload).not.toHaveProperty('overrides');
  });

  it('relabels the amount for a monthly policy', async () => {
    const { user, onSubmit } = setup();
    await user.selectOptions(await screen.findByLabelText('Pay policy'), 'p2');
    expect(screen.getByLabelText('Monthly salary (₹)')).toBeInTheDocument();
    expect(screen.getByText('Sun, Sat off')).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^name/i, { selector: '#emp-name' }), 'Pooja');
    await user.type(screen.getByLabelText('Monthly salary (₹)'), '20000');
    await user.click(screen.getByRole('button', { name: /^add employee$/i }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ payPolicyId: 'p2', monthlySalary: 20000 });
  });

  it('sends overrides set for this employee', async () => {
    const { user, onSubmit } = setup();
    await screen.findByLabelText('Pay policy');
    await user.type(screen.getByLabelText(/^name/i, { selector: '#emp-name' }), 'Mukesh');
    await user.click(screen.getByText('Override for this employee'));
    await user.type(screen.getByLabelText('Overtime (× hourly wage)'), '2');
    await user.type(screen.getByLabelText('Paid leave days / year'), '6');
    await user.click(screen.getByRole('button', { name: /^add employee$/i }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].overrides).toEqual({ overtimeValue: 2, paidLeaveDays: 6 });
  });

  it('clears an override on edit by sending null', async () => {
    const { user, onSubmit } = setup({
      _id: 'e1',
      name: 'Mukesh',
      type: 'worker',
      salaryType: 'daily',
      dailyRate: 600,
      payPolicyId: 'p1',
      overrides: { overtimeValue: 2 },
    } as Employee);
    await screen.findByLabelText('Pay policy');
    await user.click(screen.getByText('Override for this employee'));
    expect(screen.getByLabelText('Overtime (× hourly wage)')).toHaveValue(2);
    await user.clear(screen.getByLabelText('Overtime (× hourly wage)'));
    await user.click(screen.getByRole('button', { name: /^update employee$/i }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      payPolicyId: 'p1',
      dailyRate: 600,
      overrides: { overtimeValue: null, offDayValue: null, paidLeaveDays: null },
    });
  });

  it('offers built-in Standard for an employee not on a policy yet', async () => {
    const { user, onSubmit } = setup({
      _id: 'e2',
      name: 'Old',
      type: 'worker',
      salaryType: 'monthly',
      monthlySalary: 18000,
      overtimeRatePerHour: 50,
    } as Employee);
    const select = await screen.findByLabelText('Pay policy');
    expect(select).toHaveValue('');
    expect(screen.getByRole('option', { name: 'Standard (built-in)' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^update employee$/i }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ monthlySalary: 18000 });
    expect(onSubmit.mock.calls[0][0]).not.toHaveProperty('payPolicyId');
  });

  it('blocks a multiplier override above 5', async () => {
    const { user, onSubmit } = setup();
    await screen.findByLabelText('Pay policy');
    await user.type(screen.getByLabelText(/^name/i, { selector: '#emp-name' }), 'X');
    await user.click(screen.getByText('Override for this employee'));
    await user.type(screen.getByLabelText('Overtime (× hourly wage)'), '6');
    await user.click(screen.getByRole('button', { name: /^add employee$/i }));
    expect(await screen.findByText('A multiplier can be at most 5')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('keeps an employee on an archived policy in policy mode when editing', async () => {
    const archived = policy({ _id: 'p3', name: 'Old crew', isDefault: false, isArchived: true });
    server.use(
      http.get(apiUrl('/businesses/biz-1/pay-policies'), ({ request }) =>
        ok(
          new URL(request.url).searchParams.get('includeArchived') === 'true'
            ? [...policies, archived]
            : policies
        )
      )
    );
    renderWithProviders(
      <EmployeeForm
        initialData={
          {
            _id: 'e1',
            businessId: 'biz-1',
            name: 'Raju',
            type: 'worker',
            salaryType: 'daily',
            dailyRate: 500,
            payPolicyId: 'p3',
            isActive: true,
            createdAt: '',
            updatedAt: '',
          } as Employee
        }
        onSubmit={vi.fn()}
        onCancel={vi.fn()}
      />,
      { preloadedState: signedIn() }
    );
    await waitFor(() => expect(screen.getByLabelText('Pay policy')).toHaveValue('p3'));
  });

  it('blocks a negative override', async () => {
    const { user, onSubmit } = setup();
    await screen.findByLabelText('Pay policy');
    await user.type(screen.getByLabelText(/^name/i, { selector: '#emp-name' }), 'X');
    await user.click(screen.getByText('Override for this employee'));
    await user.type(screen.getByLabelText('Off day worked (× day wage)'), '-1');
    await user.click(screen.getByRole('button', { name: /^add employee$/i }));
    expect((await screen.findAllByText('Enter 0 or more')).length).toBeGreaterThan(0);
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
