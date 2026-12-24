import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { WeekStrip } from './WeekStrip';
import type { AttendanceMarks } from '../../types';
import { readCss } from '../../test/readCss';

const marks: AttendanceMarks = {
  from: '2026-12-21',
  to: '2026-12-27',
  days: [
    { date: '2026-12-22', absent: 1, halfDay: 0, leave: 0, overtimeHours: 0 },
    { date: '2026-12-23', absent: 0, halfDay: 0, leave: 0, overtimeHours: 3 },
  ],
  holidays: [{ date: '2026-12-25', name: 'Christmas' }],
  weeklyOffs: [0],
};

const setup = (over: Partial<Parameters<typeof WeekStrip>[0]> = {}) => {
  const onSelect = vi.fn();
  render(<WeekStrip selected="2026-12-24" marks={marks} onSelect={onSelect} {...over} />);
  return { onSelect, user: userEvent.setup() };
};

describe('WeekStrip', () => {
  it('shows Monday to Sunday of the selected week and selects a day', async () => {
    const { onSelect, user } = setup();
    const days = screen.getAllByRole('button', { name: /Dec/ });
    expect(days).toHaveLength(7);
    expect(days[0]).toHaveAccessibleName(/^Mon 21 Dec/);
    expect(screen.getByRole('button', { name: /^Thu 24 Dec/ })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await user.click(screen.getByRole('button', { name: /^Tue 22 Dec/ }));
    expect(onSelect).toHaveBeenCalledWith('2026-12-22');
  });

  it('moves a week back and forward', async () => {
    const { onSelect, user } = setup();
    await user.click(screen.getByRole('button', { name: 'Previous week' }));
    expect(onSelect).toHaveBeenLastCalledWith('2026-12-17');
    await user.click(screen.getByRole('button', { name: 'Next week' }));
    expect(onSelect).toHaveBeenLastCalledWith('2026-12-31');
  });

  it('picks a month and selects its first day', () => {
    const { onSelect } = setup();
    fireEvent.change(screen.getByLabelText('Month'), { target: { value: '2027-02' } });
    expect(onSelect).toHaveBeenCalledWith('2027-02-01');
  });

  it('shows dots for absence and overtime', () => {
    setup();
    expect(screen.getByRole('button', { name: /^Tue 22 Dec/ })).toHaveAccessibleName(
      'Tue 22 Dec, 1 absent'
    );
    expect(screen.getByRole('button', { name: /^Wed 23 Dec/ })).toHaveAccessibleName(
      'Wed 23 Dec, overtime'
    );
    expect(
      screen.getByRole('button', { name: /^Tue 22 Dec/ }).querySelector('[data-dot="away"]')
    ).not.toBeNull();
    expect(
      screen.getByRole('button', { name: /^Wed 23 Dec/ }).querySelector('[data-dot="ot"]')
    ).not.toBeNull();
  });

  it('dims off days and names holidays', () => {
    setup();
    expect(screen.getByRole('button', { name: /^Sun 27 Dec/ })).toHaveAttribute('data-off');
    expect(screen.getByRole('button', { name: /^Fri 25 Dec/ })).toHaveAccessibleName(
      'Fri 25 Dec, Christmas'
    );
    expect(screen.getByRole('button', { name: /^Fri 25 Dec/ })).toHaveAttribute('data-off');
    expect(screen.getByRole('button', { name: /^Mon 21 Dec/ })).not.toHaveAttribute('data-off');
  });

  it('swipes to the next week', () => {
    const { onSelect } = setup();
    const strip = screen.getByRole('group', { name: 'Week' });
    fireEvent.pointerDown(strip, { clientX: 200 });
    fireEvent.pointerUp(strip, { clientX: 100 });
    expect(onSelect).toHaveBeenCalledWith('2026-12-31');
  });

  it('day cells are its own buttons, not restyled kit buttons, and at least 44px on phones', async () => {
    setup();
    const day = screen.getByRole('button', { name: /^Thu 24 Dec/ });
    expect(day.className).toMatch(/day/);
    expect(day.className).not.toMatch(/(^|\s|_)(secondary|ghost|primary)(_|\s|$)/);
    const css = await readCss('src/components/attendance/WeekStrip.module.css');
    expect(css).not.toMatch(/opacity/);
    const phone = css.slice(css.indexOf('@media (max-width: 480px)'));
    expect(phone).toMatch(/\.days\s*\{[^}]*gap:\s*0/);
  });
});
