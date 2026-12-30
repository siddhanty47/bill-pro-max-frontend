import { act, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders, signedIn } from '../test/render';
import { useAuth } from './useAuth';

let finish: () => void = () => {};
vi.mock('../api/authApi', async original => ({
  ...(await original<typeof import('../api/authApi')>()),
  signOut: () => new Promise<void>(resolve => (finish = resolve)),
}));

function Probe() {
  const { logout, isLoading, isAuthenticated } = useAuth();
  return (
    <button type="button" onClick={() => void logout()}>
      {isLoading ? 'closing' : isAuthenticated ? 'in' : 'out'}
    </button>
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
