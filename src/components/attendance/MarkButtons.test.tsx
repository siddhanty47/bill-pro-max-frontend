import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { MarkButtons } from './MarkButtons';

const setup = (over: Partial<Parameters<typeof MarkButtons>[0]> = {}) => {
  const onChange = vi.fn();
  const onMore = vi.fn();
  render(
    <MarkButtons
      name="Ravi"
      status={null}
      isOffDay={false}
      overtimeHours={0}
      onChange={onChange}
      onMore={onMore}
      {...over}
    />
  );
  return { onChange, onMore, user: userEvent.setup() };
};

describe('MarkButtons', () => {
  it('names a row with a pending request and marks it', () => {
    setup({ pending: true });
    const group = screen.getByRole('group', { name: 'Ravi, request pending' });
    expect(group).toHaveAttribute('data-pending', 'true');
  });

  it('clears a mark when the active status is tapped again', async () => {
    const { onChange, user } = setup({ status: 'absent' });
    expect(screen.getByRole('button', { name: 'Absent' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Absent' }));
    expect(onChange).toHaveBeenCalledWith({ status: null });
  });

  it('sets a status from unmarked', async () => {
    const { onChange, user } = setup();
    await user.click(screen.getByRole('button', { name: 'Half day' }));
    expect(onChange).toHaveBeenCalledWith({ status: 'half-day' });
  });

  it('does nothing when tapping implicit present', async () => {
    const { onChange, user } = setup();
    const p = screen.getByRole('button', { name: 'Present' });
    expect(p).toHaveAttribute('aria-pressed', 'true');
    expect(p).toHaveAttribute('data-implicit');
    await user.click(p);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('shows Off and marks present on an off day', async () => {
    const { onChange, user } = setup({ isOffDay: true });
    expect(screen.getByText('Off')).toBeInTheDocument();
    const p = screen.getByRole('button', { name: 'Present' });
    expect(p).toHaveAttribute('aria-pressed', 'false');
    await user.click(p);
    expect(onChange).toHaveBeenCalledWith({ status: 'present' });
  });

  it('shows leave and overtime, and opens more', async () => {
    const { onMore, user } = setup({ status: 'leave', overtimeHours: 3 });
    expect(screen.getByText('Leave')).toBeInTheDocument();
    expect(screen.getByText('3h')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'More for Ravi' }));
    expect(onMore).toHaveBeenCalled();
  });

  it('names the group after the employee', () => {
    setup();
    expect(screen.getByRole('group', { name: 'Ravi' })).toBeInTheDocument();
  });
});
