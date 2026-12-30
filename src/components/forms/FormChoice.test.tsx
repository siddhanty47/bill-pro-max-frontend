import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useForm } from 'react-hook-form';
import { describe, expect, it, vi } from 'vitest';
import { Field } from '../ui';
import { BILLING_CYCLES } from './billingCycles';
import { FormChoice } from './FormChoice';

function Form({ onSubmit, onPick }: { onSubmit: (v: unknown) => void; onPick: () => void }) {
  const { control, handleSubmit, setFocus } = useForm({ defaultValues: { cycle: 'monthly' } });
  return (
    <form onSubmit={handleSubmit(v => onSubmit(v))}>
      <Field label="Billing cycle" hint="How often you bill">
        <FormChoice control={control} name="cycle" options={BILLING_CYCLES} onPick={onPick} />
      </Field>
      <button type="button" onClick={() => setFocus('cycle')}>
        Go
      </button>
      <button>Save</button>
    </form>
  );
}

describe('FormChoice', () => {
  it('takes its name and hint from the Field, and submits the pick', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const onPick = vi.fn();
    render(<Form onSubmit={onSubmit} onPick={onPick} />);
    const group = screen.getByRole('radiogroup', { name: 'Billing cycle' });
    expect(group).toHaveAccessibleDescription('How often you bill');
    expect(screen.getByRole('radio', { name: 'Monthly' })).toBeChecked();
    await user.click(screen.getByRole('radio', { name: 'Weekly' }));
    expect(onPick).toHaveBeenCalledWith('weekly');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit).toHaveBeenCalledWith({ cycle: 'weekly' });
  });

  it('focuses the picked option when the form asks', async () => {
    const user = userEvent.setup();
    render(<Form onSubmit={() => {}} onPick={() => {}} />);
    await user.click(screen.getByRole('button', { name: 'Go' }));
    expect(screen.getByRole('radio', { name: 'Monthly' })).toHaveFocus();
  });
});
