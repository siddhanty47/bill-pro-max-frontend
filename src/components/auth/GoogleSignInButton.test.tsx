import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { GoogleSignInButton } from './GoogleSignInButton';

const button = () => screen.getByRole('button', { name: 'Continue with Google' });

describe('GoogleSignInButton', () => {
  it('stays busy while the browser leaves for Google, and is free after coming back', async () => {
    render(<GoogleSignInButton onStart={vi.fn().mockResolvedValue(true)} />);
    fireEvent.click(button());
    await waitFor(() => expect(button()).toHaveAttribute('aria-busy', 'true'));
    await Promise.resolve();
    expect(button()).toBeDisabled();

    fireEvent(window, Object.assign(new Event('pageshow'), { persisted: true }));
    expect(button()).toBeEnabled();
  });

  it('is free again when the sign-in could not start', async () => {
    render(<GoogleSignInButton onStart={vi.fn().mockResolvedValue(false)} />);
    fireEvent.click(button());
    expect(button()).toBeDisabled();
    await waitFor(() => expect(button()).toBeEnabled());
  });
});
