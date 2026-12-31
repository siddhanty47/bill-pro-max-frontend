import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resendConfirmation } from '../../api/authApi';
import { ResendConfirmation } from './ResendConfirmation';

vi.mock('../../api/authApi', () => ({ resendConfirmation: vi.fn() }));

const button = () => screen.getByRole('button');
const click = () => act(async () => void fireEvent.click(button()));

describe('ResendConfirmation', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(resendConfirmation).mockReset().mockResolvedValue(undefined);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('sends the link again, then waits a minute before allowing another', async () => {
    render(<ResendConfirmation email="ravi@example.com" />);
    expect(button()).toHaveTextContent('Send again');

    await click();
    expect(resendConfirmation).toHaveBeenCalledWith('ravi@example.com');
    expect(screen.getByRole('status')).toHaveTextContent(
      'Sent. Check your spam folder too. You can send again in a minute.'
    );
    expect(button()).toBeDisabled();

    act(() => void vi.advanceTimersByTime(59_000));
    expect(button()).toBeDisabled();
    act(() => void vi.advanceTimersByTime(1_000));
    expect(button()).toBeEnabled();
  });

  it('shows why it failed and lets the person try again', async () => {
    vi.mocked(resendConfirmation).mockRejectedValue(new Error('Email rate limit exceeded'));
    render(<ResendConfirmation email="ravi@example.com" />);
    await click();
    expect(screen.getByRole('alert')).toHaveTextContent('Email rate limit exceeded');
    expect(button()).toBeEnabled();
  });
});
