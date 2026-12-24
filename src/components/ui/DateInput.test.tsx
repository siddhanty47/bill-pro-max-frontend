import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DateInput, type DateInputProps } from './DateInput';
import { Field } from './Field';

function Harness({
  initial = '2026-12-17',
  onChange,
  ...rest
}: Partial<DateInputProps> & { initial?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <DateInput
      aria-label="Date"
      {...rest}
      value={value}
      onChange={iso => {
        onChange?.(iso);
        setValue(iso);
      }}
    />
  );
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-24T06:00:00Z'));
});
afterEach(() => vi.useRealTimers());

const box = () => screen.getByRole('textbox', { name: 'Date' });

describe('DateInput typed box', () => {
  it('shows DD/MM/YYYY', () => {
    render(<Harness />);
    expect(box()).toHaveValue('17/12/2026');
    expect(box()).toHaveAttribute('placeholder', 'DD/MM/YYYY');
  });

  it('typing 3112 + Enter sends 2026-12-31', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Harness onChange={onChange} />);
    await user.clear(box());
    await user.type(box(), '3112{Enter}');
    expect(onChange).toHaveBeenCalledWith('2026-12-31');
    expect(box()).toHaveValue('31/12/2026');
  });

  it('a complete date counts as soon as it is typed or pasted', () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} max="2026-12-24" />);
    fireEvent.change(box(), { target: { value: '05/12/2026' } });
    expect(onChange).toHaveBeenLastCalledWith('2026-12-05');
    fireEvent.change(box(), { target: { value: '2026-12-06' } });
    expect(onChange).toHaveBeenLastCalledWith('2026-12-06');
    expect(box()).toHaveValue('06/12/2026');
    fireEvent.change(box(), { target: { value: '05/12/20' } });
    fireEvent.change(box(), { target: { value: '25/12/2026' } });
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it('blur commits a typed date', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Harness onChange={onChange} />);
    await user.clear(box());
    await user.type(box(), '1/12');
    await user.tab();
    expect(onChange).toHaveBeenCalledWith('2026-12-01');
  });

  it('an impossible or out-of-range date reverts and sends nothing', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Harness onChange={onChange} max="2026-12-24" />);
    await user.clear(box());
    await user.type(box(), '25/12/2026{Enter}');
    expect(box()).toHaveValue('17/12/2026');
    await user.clear(box());
    await user.type(box(), '29/02/2027{Enter}');
    expect(box()).toHaveValue('17/12/2026');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('ArrowUp moves a day, ArrowDown back, not past max', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Harness onChange={onChange} initial="2026-12-23" max="2026-12-24" />);
    await user.click(box());
    await user.keyboard('{ArrowUp}');
    expect(onChange).toHaveBeenLastCalledWith('2026-12-24');
    await user.keyboard('{ArrowUp}');
    expect(onChange).toHaveBeenCalledTimes(1);
    await user.keyboard('{ArrowDown}');
    expect(onChange).toHaveBeenLastCalledWith('2026-12-23');
  });

  it('ArrowUp on an empty box starts from today', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Harness onChange={onChange} initial="" clearable />);
    await user.click(box());
    await user.keyboard('{ArrowUp}');
    expect(onChange).toHaveBeenLastCalledWith('2026-12-25');
  });

  it("empty + clearable sends ''; not clearable reverts", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    const { unmount } = render(<Harness onChange={onChange} clearable />);
    await user.clear(box());
    await user.tab();
    expect(onChange).toHaveBeenCalledWith('');
    unmount();
    onChange.mockClear();
    render(<Harness onChange={onChange} />);
    await user.clear(box());
    await user.tab();
    expect(onChange).not.toHaveBeenCalled();
    expect(box()).toHaveValue('17/12/2026');
  });

  it('shows a new value from outside', () => {
    const { rerender } = render(
      <DateInput aria-label="Date" value="2026-12-01" onChange={vi.fn()} />
    );
    rerender(<DateInput aria-label="Date" value="2026-12-05" onChange={vi.fn()} />);
    expect(box()).toHaveValue('05/12/2026');
  });

  it('Enter in an untouched box is left to the form', async () => {
    const onSubmit = vi.fn((e: { preventDefault: () => void }) => e.preventDefault());
    const user = userEvent.setup();
    render(
      <form onSubmit={onSubmit}>
        <Harness />
        <button type="submit">Save</button>
      </form>
    );
    await user.click(box());
    await user.keyboard('{Enter}');
    expect(onSubmit).toHaveBeenCalledTimes(1);
    await user.clear(box());
    await user.type(box(), '0112{Enter}');
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('Field label targets the text box and passes aria-invalid', () => {
    render(
      <Field label="Challan date" error="Pick a date" required>
        <DateInput value="2026-12-17" onChange={vi.fn()} />
      </Field>
    );
    const input = screen.getByLabelText(/Challan date/);
    expect(input.tagName).toBe('INPUT');
    expect(input).toHaveValue('17/12/2026');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toBeRequired();
    expect(input).toHaveAccessibleDescription('Pick a date');
  });

  it('has a Choose date button', () => {
    render(<Harness />);
    expect(screen.getByRole('button', { name: 'Choose date' })).toBeInTheDocument();
  });
});

function phone(on: boolean) {
  vi.stubGlobal(
    'matchMedia',
    (q: string) =>
      ({
        matches: on && q.includes('max-width: 768px'),
        media: q,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList
  );
}

describe('DateInput calendar', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('desktop: Choose date opens a popover; picking closes it and sends the date', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Harness onChange={onChange} />);
    await user.click(screen.getByRole('button', { name: 'Choose date' }));
    const pop = screen.getByRole('dialog', { name: 'Choose date' });
    expect(within(pop).getByRole('gridcell', { name: '17 December 2026' })).toHaveFocus();
    await user.click(within(pop).getByRole('gridcell', { name: '20 December 2026' }));
    expect(onChange).toHaveBeenCalledWith('2026-12-20');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(box()).toHaveValue('20/12/2026');
    expect(box()).toHaveFocus();
  });

  it('desktop: Escape closes and refocuses; an outside press closes', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(
      <>
        <Harness onChange={onChange} />
        <p>elsewhere</p>
      </>
    );
    await user.click(screen.getByRole('button', { name: 'Choose date' }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(box()).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Choose date' }));
    fireEvent.pointerDown(screen.getByText('elsewhere'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('desktop: the button toggles the popover', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const trigger = screen.getByRole('button', { name: 'Choose date' });
    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    fireEvent.pointerDown(trigger);
    await user.click(trigger);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('phone: tapping the box opens a sheet; pick then Done sends the date', async () => {
    phone(true);
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Harness onChange={onChange} sheetTitle="Challan date" />);
    expect(box()).toHaveAttribute('readonly');
    expect(box()).not.toHaveAttribute('inputmode');
    await user.click(box());
    const sheet = screen.getByRole('dialog', { name: 'Challan date' });
    await user.click(within(sheet).getByRole('gridcell', { name: '20 December 2026' }));
    expect(onChange).not.toHaveBeenCalled();
    expect(within(sheet).getByRole('textbox')).toHaveValue('20/12/2026');
    await user.click(within(sheet).getByRole('button', { name: 'Done' }));
    expect(onChange).toHaveBeenCalledWith('2026-12-20');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('phone: typing in the sheet then Done sends it; closing without Done sends nothing', async () => {
    phone(true);
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Harness onChange={onChange} />);
    await user.click(screen.getByRole('button', { name: 'Choose date' }));
    const sheet = screen.getByRole('dialog', { name: 'Choose date' });
    await user.click(within(sheet).getByRole('gridcell', { name: '5 December 2026' }));
    await user.click(within(sheet).getByRole('button', { name: 'Close' }));
    expect(onChange).not.toHaveBeenCalled();
    await user.click(box());
    const again = screen.getByRole('dialog', { name: 'Choose date' });
    const typed = within(again).getByRole('textbox');
    await user.clear(typed);
    await user.type(typed, '0112{Enter}');
    await user.click(within(again).getByRole('button', { name: 'Done' }));
    expect(onChange).toHaveBeenCalledWith('2026-12-01');
  });

  it('phone: Done keeps a date typed in the sheet box even without Enter or blur', async () => {
    phone(true);
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Harness onChange={onChange} max="2026-12-24" />);
    await user.click(box());
    const sheet = screen.getByRole('dialog', { name: 'Choose date' });
    const typed = within(sheet).getByRole('textbox');
    await user.clear(typed);
    await user.type(typed, '0312');
    fireEvent.click(within(sheet).getByRole('button', { name: 'Done' }));
    expect(onChange).toHaveBeenCalledWith('2026-12-03');
  });

  it('phone: Done ignores an impossible typed date and keeps the picked one', async () => {
    phone(true);
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Harness onChange={onChange} max="2026-12-24" />);
    await user.click(box());
    const sheet = screen.getByRole('dialog', { name: 'Choose date' });
    const typed = within(sheet).getByRole('textbox');
    await user.clear(typed);
    await user.type(typed, '3012');
    fireEvent.click(within(sheet).getByRole('button', { name: 'Done' }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('phone: a Field label titles the sheet', async () => {
    phone(true);
    const user = userEvent.setup();
    render(
      <Field label="Bill date">
        <DateInput value="2026-12-17" onChange={vi.fn()} />
      </Field>
    );
    await user.click(screen.getByLabelText('Bill date'));
    expect(screen.getByRole('dialog', { name: 'Bill date' })).toBeInTheDocument();
  });

  it('phone: Enter or Space on the box opens the sheet', async () => {
    phone(true);
    const user = userEvent.setup();
    render(<Harness />);
    box().focus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('dialog', { name: 'Choose date' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    box().focus();
    await user.keyboard(' ');
    expect(screen.getByRole('dialog', { name: 'Choose date' })).toBeInTheDocument();
  });

  it('desktop: typing a date while the calendar is open shows its month', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('button', { name: 'Choose date' }));
    await user.click(box());
    await user.clear(box());
    await user.type(box(), '01/01/2027{Enter}');
    expect(screen.getByRole('grid', { name: 'January 2027' })).toBeInTheDocument();
  });

  it('desktop: focus moving out of the field and calendar closes it', async () => {
    const user = userEvent.setup();
    render(
      <>
        <Harness />
        <button type="button">Next field</button>
      </>
    );
    await user.click(screen.getByRole('button', { name: 'Choose date' }));
    act(() => screen.getByRole('button', { name: 'Next field' }).focus());
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('disabled: no calendar', async () => {
    const user = userEvent.setup();
    render(<Harness disabled />);
    await user.click(screen.getByRole('button', { name: 'Choose date' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
