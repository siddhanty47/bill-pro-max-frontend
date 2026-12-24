import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Field } from './Field';
import { MonthInput } from './MonthInput';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-24T06:00:00Z'));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function Harness({ onChange }: { onChange: (m: string) => void }) {
  const [month, setMonth] = useState('2026-12');
  return (
    <Field label="Month">
      <MonthInput
        value={month}
        max="2026-12"
        onChange={m => {
          onChange(m);
          setMonth(m);
        }}
      />
    </Field>
  );
}

describe('MonthInput', () => {
  it('shows the month; opening and picking Mar 2026 sends 2026-03', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Harness onChange={onChange} />);
    const box = screen.getByLabelText('Month');
    expect(box).toHaveValue('December 2026');
    await user.click(box);
    const pop = screen.getByRole('dialog', { name: 'Choose month' });
    expect(within(pop).getByRole('button', { name: 'Next year' })).toBeDisabled();
    await user.click(within(pop).getByRole('button', { name: 'Mar' }));
    expect(onChange).toHaveBeenCalledWith('2026-03');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(box).toHaveValue('March 2026');
    expect(box).toHaveFocus();
  });

  it('opens from the keyboard and the button; Escape closes', async () => {
    const user = userEvent.setup();
    render(<Harness onChange={vi.fn()} />);
    await user.tab();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('dialog', { name: 'Choose month' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Choose month' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Choose month' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('phone: opens a sheet and a pick closes it', async () => {
    vi.stubGlobal(
      'matchMedia',
      (q: string) =>
        ({
          matches: q.includes('768'),
          media: q,
          addEventListener: () => {},
          removeEventListener: () => {},
        }) as unknown as MediaQueryList
    );
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Harness onChange={onChange} />);
    await user.click(screen.getByLabelText('Month'));
    const sheet = screen.getByRole('dialog', { name: 'Choose month' });
    await user.click(within(sheet).getByRole('button', { name: 'Jan' }));
    expect(onChange).toHaveBeenCalledWith('2026-01');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
