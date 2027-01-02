import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { describe, expect, it, vi } from 'vitest';
import { Field, Input } from './Field';
import { groupDigits } from './useGroupedValue';

describe('groupDigits', () => {
  it.each([
    ['150000', '1,50,000'],
    ['-12345678.5', '-1,23,45,678.5'],
    ['1500.', '1,500.'],
    ['999', ''],
    ['', ''],
    ['12ab', ''],
  ])('%s reads "%s"', (raw, shown) => expect(groupDigits(raw)).toBe(shown));
});

describe('Input money', () => {
  it('keeps a plain number, shows ₹ and commas, and describes the unit', async () => {
    const user = userEvent.setup();
    render(
      <Field label="Amount" hint="Before tax">
        <Input money suffix="/ day" />
      </Field>
    );
    const box = screen.getByLabelText('Amount');
    await user.type(box, '150000');
    expect(box).toHaveValue(150000);
    expect(screen.getByText('1,50,000')).toHaveAttribute('aria-hidden', 'true');
    expect(box).toHaveAccessibleDescription(/₹ \/ day/);
    expect(box).toHaveAccessibleDescription(/Before tax/);
    await user.clear(box);
    expect(screen.queryByText('1,50,000')).not.toBeInTheDocument();
  });

  it('follows values the form sets, resets and submits', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    function Form() {
      const { register, setValue, reset, handleSubmit } = useForm({
        defaultValues: { amount: 2500 },
      });
      return (
        <form onSubmit={handleSubmit(v => onSubmit(v))}>
          <Input money aria-label="Amount" {...register('amount', { valueAsNumber: true })} />
          <button type="button" onClick={() => setValue('amount', 75000)}>
            Fill
          </button>
          <button type="button" onClick={() => reset()}>
            Reset
          </button>
          <button>Save</button>
        </form>
      );
    }
    render(<Form />);
    expect(screen.getByText('2,500')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Fill' }));
    expect(screen.getByText('75,000')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit).toHaveBeenCalledWith({ amount: 75000 });
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.getByText('2,500')).toBeInTheDocument();
  });

  it('follows a controlled value', async () => {
    const user = userEvent.setup();
    function Late() {
      const [value, setValue] = useState('');
      return (
        <>
          <Input
            money
            type="text"
            aria-label="Amount"
            value={value}
            onChange={e => setValue(e.target.value)}
          />
          <button onClick={() => setValue('40000')}>Fill</button>
        </>
      );
    }
    render(<Late />);
    await user.click(screen.getByRole('button', { name: 'Fill' }));
    expect(screen.getByText('40,000')).toBeInTheDocument();
  });

  it('scrolling over a focused number box leaves it instead of changing it', () => {
    render(<Input money aria-label="Amount" defaultValue={5} />);
    const box = screen.getByLabelText('Amount');
    box.focus();
    fireEvent.wheel(box);
    expect(box).not.toHaveFocus();
    expect(box).toHaveValue(5);
  });
});

describe('Input stepper', () => {
  it('steps the value, stops at 0 and tells the form', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Input stepper suffix="days" aria-label="Payment due" onChange={onChange} />);
    const box = screen.getByLabelText('Payment due');
    await user.click(screen.getByRole('button', { name: 'Increase' }));
    await user.click(screen.getByRole('button', { name: 'Increase' }));
    expect(box).toHaveValue(2);
    expect(onChange).toHaveBeenCalledTimes(2);
    for (let i = 0; i < 3; i++) await user.click(screen.getByRole('button', { name: 'Decrease' }));
    expect(box).toHaveValue(0);
  });

  it('is off while the field is disabled', () => {
    render(<Input stepper disabled aria-label="Days" />);
    expect(screen.getByRole('button', { name: 'Increase' })).toBeDisabled();
  });
});

describe('Money box with its value from outside', () => {
  function Rent() {
    const [rent, setRent] = useState('');
    return (
      <>
        <Input money aria-label="Rent" value={rent} onChange={e => setRent(e.target.value)} />
        <p>Rent is {rent || 'empty'}</p>
      </>
    );
  }

  it('keeps what is typed', async () => {
    const user = userEvent.setup();
    render(<Rent />);
    await user.type(screen.getByLabelText('Rent'), '1250');
    expect(screen.getByText('Rent is 1250')).toBeInTheDocument();
    expect(await screen.findByText('1,250')).toBeInTheDocument();
  });
});
