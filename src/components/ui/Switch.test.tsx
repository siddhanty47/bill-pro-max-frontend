import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Switch } from './Switch';

describe('Switch', () => {
  it('is a named switch that reports its state', () => {
    render(<Switch label="Assistant mode" checked={false} onChange={() => {}} />);
    const sw = screen.getByRole('switch', { name: 'Assistant mode' });
    expect(sw).toHaveAttribute('aria-checked', 'false');
    expect(sw).toHaveAttribute('title', 'Assistant mode');
  });

  it('calls onChange with the next state on click and keyboard', async () => {
    const onChange = vi.fn();
    render(<Switch label="Assistant mode" checked onChange={onChange} />);
    const sw = screen.getByRole('switch', { name: 'Assistant mode' });
    expect(sw).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(sw);
    expect(onChange).toHaveBeenLastCalledWith(false);
    sw.focus();
    await userEvent.keyboard(' ');
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it('renders the thumb icon and the ai tone', () => {
    const { container } = render(
      <Switch label="Assistant mode" checked onChange={() => {}} icon="spark" tone="ai" />
    );
    expect(container.querySelector('svg')).not.toBeNull();
    expect(screen.getByRole('switch').className).toMatch(/ai/);
  });
});
