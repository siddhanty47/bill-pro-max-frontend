import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { DaySheet } from './DaySheet';

const setup = (over: Partial<Parameters<typeof DaySheet>[0]> = {}) => {
  const onSave = vi.fn();
  const onClose = vi.fn();
  render(
    <DaySheet
      isOpen
      onClose={onClose}
      title="Ravi · Thu 24 Dec"
      status={null}
      overtimeHours={0}
      notes=""
      shiftHours={9}
      onSave={onSave}
      {...over}
    />
  );
  return { onSave, onClose, user: userEvent.setup() };
};

describe('DaySheet', () => {
  it('full shift chip sets hours to the shift', async () => {
    const { onSave, user } = setup({ status: 'present' });
    await user.click(screen.getByRole('button', { name: 'Full shift' }));
    expect(screen.getByLabelText('Overtime hours')).toHaveValue('9');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSave).toHaveBeenCalledWith({ status: 'present', overtimeHours: 9, notes: '' });
  });

  it('saving overtime on an unmarked day sends present', async () => {
    const { onSave, user } = setup();
    await user.click(screen.getByRole('button', { name: '2h' }));
    await user.click(screen.getByRole('button', { name: 'Add half an hour' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSave).toHaveBeenCalledWith({ status: 'present', overtimeHours: 2.5, notes: '' });
  });

  it('saves leave with a note and no overtime', async () => {
    const { onSave, user } = setup({ status: 'absent', overtimeHours: 1 });
    await user.click(screen.getByRole('radio', { name: 'Leave' }));
    await user.type(screen.getByLabelText('Note'), 'wedding');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSave).toHaveBeenCalledWith({ status: 'leave', overtimeHours: 0, notes: 'wedding' });
  });

  it('hides overtime unless present; absent saves 0 hours', async () => {
    const { onSave, user } = setup({ status: 'present', overtimeHours: 2 });
    expect(screen.getByLabelText('Overtime hours')).toHaveValue('2');
    await user.click(screen.getByRole('radio', { name: 'Absent' }));
    expect(screen.queryByLabelText('Overtime hours')).toBeNull();
    expect(screen.queryByRole('group', { name: 'Overtime presets' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSave).toHaveBeenCalledWith({ status: 'absent', overtimeHours: 0, notes: '' });
  });

  it('switching away from present and back resets the hours to 0', async () => {
    const { user } = setup({ status: 'present', overtimeHours: 2 });
    await user.click(screen.getByRole('radio', { name: 'Absent' }));
    await user.click(screen.getByRole('radio', { name: 'Present' }));
    expect(screen.getByLabelText('Overtime hours')).toHaveValue('0');
  });

  it('half day and leave show no overtime', async () => {
    const { user } = setup({ status: 'half-day' });
    expect(screen.queryByLabelText('Overtime hours')).toBeNull();
    await user.click(screen.getByRole('radio', { name: 'Leave' }));
    expect(screen.queryByLabelText('Overtime hours')).toBeNull();
  });

  it('saving nothing on an unmarked day sends no status', async () => {
    const { onSave, user } = setup();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSave).toHaveBeenCalledWith({ status: null });
  });

  it('clear sends null', async () => {
    const { onSave, user } = setup({ status: 'absent' });
    await user.click(screen.getByRole('button', { name: 'Clear mark' }));
    expect(onSave).toHaveBeenCalledWith({ status: null });
  });

  it('hours stay between 0 and 24', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Remove half an hour' }));
    expect(screen.getByLabelText('Overtime hours')).toHaveValue('0');
  });

  it('takes typed decimal hours', async () => {
    const { onSave, user } = setup({ status: 'present' });
    const input = screen.getByLabelText('Overtime hours');
    await user.clear(input);
    await user.type(input, '1.5');
    expect(input).toHaveValue('1.5');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSave).toHaveBeenCalledWith({ status: 'present', overtimeHours: 1.5, notes: '' });
  });

  it('keeps typed hours within 0 to 24', async () => {
    const { onSave, user } = setup({ status: 'present' });
    const input = screen.getByLabelText('Overtime hours');
    await user.clear(input);
    await user.type(input, '30');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSave).toHaveBeenCalledWith({ status: 'present', overtimeHours: 24, notes: '' });
  });
});
