import { describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../test/render';
import { PayPolicyForm } from './PayPolicyForm';
import type { PayPolicy } from '../../types';

function setup(initialData?: PayPolicy) {
  const onSubmit = vi.fn();
  renderWithProviders(
    <>
      <PayPolicyForm formId="pp" initialData={initialData} onSubmit={onSubmit} />
      <button type="submit" form="pp">
        Save
      </button>
    </>
  );
  return { onSubmit, user: userEvent.setup() };
}

describe('PayPolicyForm', () => {
  it('submits the defaults with typed numbers', async () => {
    const { onSubmit, user } = setup();
    await user.type(screen.getByLabelText(/policy name/i), 'Site labour');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit).toHaveBeenCalledWith({
      name: 'Site labour',
      payType: 'monthly',
      shiftHours: 9,
      weeklyOffs: [0],
      overtime: { kind: 'none', value: 0 },
      offDayWork: { kind: 'day_multiplier', value: 1 },
      paidLeave: { per: 'year', days: 0, carryForward: false, carryCap: 0 },
    });
  });

  it('hides the overtime value for no overtime and offers chips for multipliers', async () => {
    const { user } = setup();
    expect(screen.queryByLabelText(/overtime value/i)).not.toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText(/overtime pay/i), 'hour_multiplier');
    const group = screen.getByRole('group', { name: /overtime multiplier/i });
    await user.click(within(group).getByRole('button', { name: '1.5×' }));
    expect(screen.getByLabelText(/overtime value/i)).toHaveValue('1.5');
    expect(screen.getByText(/1\.5 × hourly wage \(₹100\/h\)/)).toBeInTheDocument();
  });

  it('toggles weekly offs and sends them', async () => {
    const { onSubmit, user } = setup();
    await user.type(screen.getByLabelText(/policy name/i), 'Weekend crew');
    await user.click(screen.getByRole('button', { name: 'Sat' }));
    await user.click(screen.getByRole('button', { name: 'Sun' }));
    expect(screen.getByRole('button', { name: 'Sat' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ weeklyOffs: [6] });
  });

  it('blocks a zero-hour shift and a multiplier above 5', async () => {
    const { onSubmit, user } = setup();
    await user.type(screen.getByLabelText(/policy name/i), 'X');
    await user.clear(screen.getByLabelText(/shift hours/i));
    await user.type(screen.getByLabelText(/shift hours/i), '0');
    await user.selectOptions(screen.getByLabelText(/overtime pay/i), 'hour_multiplier');
    await user.clear(screen.getByLabelText(/overtime value/i));
    await user.type(screen.getByLabelText(/overtime value/i), '6');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getAllByText('Shift must be 1 to 24 hours').length).toBeGreaterThan(0);
    expect(screen.getAllByText('A multiplier can be at most 5').length).toBeGreaterThan(0);
  });

  it('shows the carry cap only with carry forward, and sends paid leave', async () => {
    const { onSubmit, user } = setup();
    await user.type(screen.getByLabelText(/policy name/i), 'Office');
    expect(screen.queryByLabelText(/carry up to/i)).not.toBeInTheDocument();
    await user.clear(screen.getByLabelText(/paid leave days/i));
    await user.type(screen.getByLabelText(/paid leave days/i), '12');
    await user.click(screen.getByLabelText(/carry unused leave/i));
    await user.clear(screen.getByLabelText(/carry up to/i));
    await user.type(screen.getByLabelText(/carry up to/i), '6');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      paidLeave: { per: 'year', days: 12, carryForward: true, carryCap: 6 },
    });
  });

  it('edits an existing policy with its values filled in', async () => {
    const { onSubmit, user } = setup({
      _id: 'p1',
      businessId: 'b1',
      name: 'Site labour',
      payType: 'daily',
      shiftHours: 8,
      weeklyOffs: [0],
      overtime: { kind: 'shift_amount', value: 400 },
      offDayWork: { kind: 'day_amount', value: 500 },
      paidLeave: { per: 'month', days: 1, carryForward: false, carryCap: 0 },
      isDefault: true,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
    });
    expect(screen.getByLabelText(/policy name/i)).toHaveValue('Site labour');
    expect(screen.getByLabelText(/overtime value/i)).toHaveValue('400');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      payType: 'daily',
      shiftHours: 8,
      overtime: { kind: 'shift_amount', value: 400 },
      offDayWork: { kind: 'day_amount', value: 500 },
      paidLeave: { per: 'month', days: 1 },
    });
  });
});
