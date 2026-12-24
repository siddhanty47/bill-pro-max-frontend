import { zodResolver } from '@hookform/resolvers/zod';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useForm } from 'react-hook-form';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { Field } from '../ui';
import { pickDate } from '../../test/pickDate';
import { FormDateInput } from './FormDateInput';

const schema = z.object({ date: z.string().min(1, 'Pick a date') });
type Values = z.infer<typeof schema>;

function Harness({
  onSubmit,
  initial = '2026-12-01',
}: {
  onSubmit: (v: Values) => void;
  initial?: string;
}) {
  const { control, handleSubmit, reset, formState } = useForm<Values>({
    defaultValues: { date: initial },
    resolver: zodResolver(schema),
  });
  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <Field label="Challan date" error={formState.errors.date?.message}>
        <FormDateInput control={control} name="date" clearable max="2026-12-24" />
      </Field>
      <button type="button" onClick={() => reset({ date: '2026-11-05' })}>
        Reset
      </button>
      <button type="submit">Save</button>
    </form>
  );
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-24T06:00:00Z'));
});
afterEach(() => vi.useRealTimers());

describe('FormDateInput', () => {
  it('onValueChange runs after the form value changes', async () => {
    const seen = vi.fn();
    function Side() {
      const { control } = useForm<Values>({ defaultValues: { date: '2026-12-01' } });
      return (
        <Field label="Start">
          <FormDateInput control={control} name="date" onValueChange={seen} />
        </Field>
      );
    }
    const user = userEvent.setup();
    render(<Side />);
    await pickDate(user, 'Start', '2026-12-05');
    expect(seen).toHaveBeenCalledWith('2026-12-05');
  });

  it('shows the default; typing a date updates the form value', async () => {
    const onSubmit = vi.fn();
    const user = userEvent.setup();
    render(<Harness onSubmit={onSubmit} />);
    expect(screen.getByLabelText('Challan date')).toHaveValue('01/12/2026');
    await pickDate(user, 'Challan date', '2026-12-20');
    expect(onSubmit).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit).toHaveBeenCalledWith({ date: '2026-12-20' }, expect.anything());
  });

  it('reset() to another value shows it', async () => {
    const user = userEvent.setup();
    render(<Harness onSubmit={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.getByLabelText('Challan date')).toHaveValue('05/11/2026');
  });

  it('a zod error shows under the Field', async () => {
    const user = userEvent.setup();
    render(<Harness onSubmit={vi.fn()} initial="" />);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    const box = screen.getByLabelText('Challan date');
    expect(await screen.findByText('Pick a date')).toBeInTheDocument();
    expect(box).toHaveAttribute('aria-invalid', 'true');
    expect(box).toHaveFocus();
  });
});
