import { render, screen } from '@testing-library/react';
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
