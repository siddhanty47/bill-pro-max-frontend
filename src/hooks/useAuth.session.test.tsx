import { act, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders, signedIn } from '../test/render';
import { useAuth } from './useAuth';

const google = vi.hoisted(() => vi.fn());
let finish: () => void = () => {};
vi.mock('../api/authApi', async original => ({
  ...(await original<typeof import('../api/authApi')>()),
  signOut: () => new Promise<void>(resolve => (finish = resolve)),
  signInWithGoogle: google,
}));

const started = vi.fn();

function Probe() {
  const { logout, loginWithGoogle, isLoading, isAuthenticated, error } = useAuth();
  return (
    <>
      <button type="button" onClick={() => void logout()}>
        {isLoading ? 'closing' : isAuthenticated ? 'in' : 'out'}
      </button>
      <button type="button" onClick={() => void loginWithGoogle('tok').then(started)}>
        google
      </button>
      <p>{error}</p>
    </>
  );
}

describe('useAuth logout', () => {
  it('shows the opening screen until the session is closed', async () => {
    const { user } = renderWithProviders(<Probe />, { preloadedState: signedIn() });
    await user.click(await screen.findByText('in'));
    expect(await screen.findByText('closing')).toBeInTheDocument();
    await act(async () => finish());
    expect(await screen.findByText('out')).toBeInTheDocument();
  });
});

describe('useAuth loginWithGoogle', () => {
  beforeEach(() => {
    started.mockReset();
    localStorage.clear();
  });

  it('says the browser is leaving for Google and keeps the invitation', async () => {
    google.mockResolvedValueOnce(undefined);
    const { user } = renderWithProviders(<Probe />);
    await user.click(screen.getByText('google'));
    expect(started).toHaveBeenCalledWith(true);
    expect(localStorage.getItem('invitation_token')).toBe('tok');
  });

  it('says it could not start, with the reason', async () => {
    google.mockRejectedValueOnce(new Error('Popup blocked'));
    const { user } = renderWithProviders(<Probe />);
    await user.click(screen.getByText('google'));
    expect(started).toHaveBeenCalledWith(false);
    expect(await screen.findByText('Popup blocked')).toBeInTheDocument();
  });
});
