import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CalendarPanel } from './CalendarPanel';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-24T06:00:00Z'));
});
afterEach(() => vi.useRealTimers());

const cell = (name: string) => screen.getByRole('gridcell', { name });

describe('CalendarPanel', () => {
  it('selected and today are marked', () => {
    render(<CalendarPanel value="2026-12-17" onPick={vi.fn()} />);
    expect(screen.getByRole('grid', { name: 'December 2026' })).toBeInTheDocument();
    expect(cell('17 December 2026')).toHaveAttribute('aria-selected', 'true');
    expect(cell('24 December 2026')).toHaveAttribute('aria-current', 'date');
    expect(cell('30 November 2026')).toHaveAttribute('data-outside');
    expect(screen.getAllByRole('columnheader').map(h => h.textContent)).toEqual([
      'Mo',
      'Tu',
      'We',
      'Th',
      'Fr',
      'Sa',
      'Su',
    ]);
  });

  it('next month slides and shows January 2027', async () => {
    const user = userEvent.setup();
    render(<CalendarPanel value="2026-12-17" onPick={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Next month' }));
    const grid = screen.getByRole('grid', { name: 'January 2027' });
    expect(grid.closest('[class*="in"]')!.className).toMatch(/next/);
    await user.click(screen.getByRole('button', { name: 'Previous month' }));
    expect(screen.getByRole('grid', { name: 'December 2026' })).toBeInTheDocument();
  });

  it('clicking a day picks it, outside days included', async () => {
    const onPick = vi.fn();
    const user = userEvent.setup();
    render(<CalendarPanel value="2026-12-17" onPick={onPick} />);
    await user.click(cell('2 January 2027'));
    expect(onPick).toHaveBeenCalledWith('2027-01-02');
  });

  it('arrow keys move focus; Enter picks', async () => {
    const onPick = vi.fn();
    const user = userEvent.setup();
    render(<CalendarPanel value="2026-12-17" onPick={onPick} autoFocus />);
    expect(cell('17 December 2026')).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(cell('18 December 2026')).toHaveFocus();
    await user.keyboard('{ArrowDown}{ArrowLeft}{ArrowLeft}{ArrowUp}');
    expect(cell('16 December 2026')).toHaveFocus();
    await user.keyboard('{End}');
    expect(cell('20 December 2026')).toHaveFocus();
    await user.keyboard('{Home}');
    expect(cell('14 December 2026')).toHaveFocus();
    await user.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}{Enter}');
    expect(onPick).toHaveBeenCalledWith('2026-12-18');
  });

  it('PageDown changes month; moving past the month edge follows it', async () => {
    const user = userEvent.setup();
    render(<CalendarPanel value="2026-12-31" onPick={vi.fn()} autoFocus />);
    await user.keyboard('{PageDown}');
    expect(screen.getByRole('grid', { name: 'January 2027' })).toBeInTheDocument();
    expect(cell('31 January 2027')).toHaveFocus();
    await user.keyboard('{PageUp}{ArrowRight}');
    expect(screen.getByRole('grid', { name: 'January 2027' })).toBeInTheDocument();
    expect(cell('1 January 2027')).toHaveFocus();
  });

  it("out-of-range day can't be picked and Today is disabled when out of range", async () => {
    const onPick = vi.fn();
    const user = userEvent.setup();
    render(
      <CalendarPanel
        value="2026-12-17"
        min="2026-12-01"
        max="2026-12-20"
        onPick={onPick}
        autoFocus
      />
    );
    expect(cell('21 December 2026')).toHaveAttribute('aria-disabled', 'true');
    await user.click(cell('21 December 2026'));
    expect(screen.getByRole('button', { name: 'Today' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Yesterday' }));
    expect(screen.getByRole('button', { name: 'Yesterday' })).toBeDisabled();
    await user.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}{Enter}');
    expect(onPick).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Next month' })).toBeDisabled();
  });

  it('Today and Yesterday pick at once', async () => {
    const onPick = vi.fn();
    const user = userEvent.setup();
    render(<CalendarPanel value="" onPick={onPick} />);
    await user.click(screen.getByRole('button', { name: 'Today' }));
    expect(onPick).toHaveBeenLastCalledWith('2026-12-24');
    await user.click(screen.getByRole('button', { name: 'Yesterday' }));
    expect(onPick).toHaveBeenLastCalledWith('2026-12-23');
  });

  it('month title opens the month grid; picking Mar shows March 2026', async () => {
    const user = userEvent.setup();
    render(<CalendarPanel value="2026-12-17" onPick={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Choose month' }));
    expect(screen.getByText('2026')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Previous year' }));
    await user.click(screen.getByRole('button', { name: 'Next year' }));
    await user.click(screen.getByRole('button', { name: 'Mar' }));
    expect(screen.getByRole('grid', { name: 'March 2026' })).toBeInTheDocument();
  });

  it('mode=month calls onMonthPick, months out of range are disabled', async () => {
    const onMonthPick = vi.fn();
    const user = userEvent.setup();
    render(
      <CalendarPanel
        mode="month"
        value="2026-12"
        max="2026-12"
        onPick={vi.fn()}
        onMonthPick={onMonthPick}
      />
    );
    expect(screen.getByRole('button', { name: 'Dec' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Next year' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Previous year' }));
    await user.click(screen.getByRole('button', { name: 'Mar' }));
    expect(onMonthPick).toHaveBeenCalledWith('2025-03');
  });

  it('a touch swipe changes month', () => {
    render(<CalendarPanel value="2026-12-17" onPick={vi.fn()} />);
    const grid = screen.getByRole('grid');
    const base = { pointerType: 'touch', pointerId: 1, clientY: 50 };
    fireEvent.pointerDown(grid, { ...base, clientX: 200 });
    fireEvent.pointerMove(grid, { ...base, clientX: 120 });
    fireEvent.pointerUp(grid, { ...base, clientX: 120 });
    expect(screen.getByRole('grid', { name: 'January 2027' })).toBeInTheDocument();
  });

  it('a swipe in the month view does not go past the allowed years', () => {
    render(
      <CalendarPanel
        mode="month"
        value="2026-12"
        max="2026-12"
        onPick={vi.fn()}
        onMonthPick={vi.fn()}
      />
    );
    const months = screen.getByRole('button', { name: 'Jan' }).parentElement!;
    const base = { pointerType: 'touch', pointerId: 1, clientY: 50 };
    fireEvent.pointerDown(months, { ...base, clientX: 200 });
    fireEvent.pointerMove(months, { ...base, clientX: 120 });
    fireEvent.pointerUp(months, { ...base, clientX: 120 });
    expect(screen.getByText('2026')).toBeInTheDocument();
  });
});
