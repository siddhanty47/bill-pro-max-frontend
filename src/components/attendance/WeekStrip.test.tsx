import { fireEvent, render, screen, within } from '@testing-library/react';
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

  it('the month picker is a MonthInput labelled Month; picking January 2027 selects 2027-01-01', async () => {
    const { onSelect, user } = setup();
    const month = screen.getByLabelText('Month');
    expect(month).toHaveValue('December 2026');
    await user.click(month);
    const pop = screen.getByRole('dialog', { name: 'Choose month' });
    await user.click(within(pop).getByRole('button', { name: 'Next year' }));
    await user.click(within(pop).getByRole('button', { name: 'Jan' }));
    expect(onSelect).toHaveBeenCalledWith('2027-01-01');
  });

  it('next week slides in from the right, the previous week from the left', () => {
    const { rerender } = render(
      <WeekStrip selected="2026-12-24" marks={marks} onSelect={vi.fn()} />
    );
    rerender(<WeekStrip selected="2026-12-31" marks={marks} onSelect={vi.fn()} />);
    const incoming = () => screen.getByRole('group', { name: 'Week' }).parentElement!;
    expect(incoming().className).toMatch(/in/);
    expect(incoming().className).toMatch(/next/);
    rerender(<WeekStrip selected="2026-12-17" marks={marks} onSelect={vi.fn()} />);
    expect(incoming().className).toMatch(/prev/);
  });

  it('another day in the same week does not slide', () => {
    const { rerender } = render(
      <WeekStrip selected="2026-12-24" marks={marks} onSelect={vi.fn()} />
    );
    rerender(<WeekStrip selected="2026-12-22" marks={marks} onSelect={vi.fn()} />);
    expect(screen.getByRole('group', { name: 'Week' }).parentElement!.className).not.toMatch(
      /next|prev/
    );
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

  it('a touch swipe left moves a week, right moves back; a mouse drag does nothing', () => {
    const { onSelect } = setup();
    const strip = screen.getByRole('group', { name: 'Week' });
    const swipe = (dx: number, pointerType = 'touch') => {
      const base = { pointerType, pointerId: 1, clientY: 40 };
      fireEvent.pointerDown(strip, { ...base, clientX: 200 });
      fireEvent.pointerMove(strip, { ...base, clientX: 200 + dx });
      fireEvent.pointerUp(strip, { ...base, clientX: 200 + dx });
    };
    swipe(-100);
    expect(onSelect).toHaveBeenLastCalledWith('2026-12-31');
    swipe(100);
    expect(onSelect).toHaveBeenLastCalledWith('2026-12-17');
    onSelect.mockClear();
    swipe(-100, 'mouse');
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('the strip owns its swipe, so a tab swipe around it ignores it', () => {
    setup();
    expect(screen.getByRole('group', { name: 'Week' }).closest('[data-no-swipe]')).not.toBeNull();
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
