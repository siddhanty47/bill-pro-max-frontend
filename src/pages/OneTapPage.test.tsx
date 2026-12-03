import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { OneTapPage, ONE_TAP_NONCE_COOKIE } from './OneTapPage';
import { renderWithProviders } from '../test/render';
import { supabase } from '../lib/supabase';

function Where() {
  const { pathname } = useLocation();
  return <div data-testid="where">{pathname}</div>;
}

function renderAt(hash: string) {
  window.history.replaceState(null, '', `/auth/one-tap${hash}`);
  return renderWithProviders(
    <Routes>
      <Route path="/auth/one-tap" element={<OneTapPage />} />
      <Route path="*" element={<Where />} />
    </Routes>,
    { route: '/auth/one-tap' }
  );
}

function setNonce(value: string) {
  document.cookie = `${ONE_TAP_NONCE_COOKIE}=${encodeURIComponent(value)}; Path=/`;
}

describe('OneTapPage', () => {
  beforeEach(() => {
    vi.mocked(supabase.auth.signInWithIdToken).mockReset();
    vi.mocked(supabase.auth.signInWithIdToken).mockResolvedValue({
      data: {},
      error: null,
    } as never);
    document.cookie = `${ONE_TAP_NONCE_COOKIE}=; Max-Age=0; Path=/`;
  });

  it('signs in with the token from the URL and the nonce from the cookie, then opens the dashboard', async () => {
    setNonce('raw-nonce');
    renderAt('#credential=google-id-token');

    expect(await screen.findByTestId('where')).toHaveTextContent('/');
    expect(supabase.auth.signInWithIdToken).toHaveBeenCalledWith({
      provider: 'google',
      token: 'google-id-token',
      nonce: 'raw-nonce',
    });
  });

  it('removes the token from the address bar and clears the nonce cookie', async () => {
    setNonce('raw-nonce');
    renderAt('#credential=google-id-token');

    await screen.findByTestId('where');
    expect(window.location.hash).toBe('');
    expect(document.cookie).not.toContain(ONE_TAP_NONCE_COOKIE);
  });

  it('refuses a token without this browser’s nonce cookie', async () => {
    renderAt('#credential=someone-elses-token');

    expect(await screen.findByText(/couldn’t sign you in with Google/)).toBeInTheDocument();
    expect(supabase.auth.signInWithIdToken).not.toHaveBeenCalled();
    expect(screen.getByRole('link', { name: 'Back to sign in' })).toHaveAttribute('href', '/login');
  });

  it('shows an error when there is no token', async () => {
    setNonce('raw-nonce');
    renderAt('');

    expect(
      await screen.findByRole('heading', { name: 'Google sign-in didn’t finish' })
    ).toBeInTheDocument();
    expect(supabase.auth.signInWithIdToken).not.toHaveBeenCalled();
  });

  it('shows an error when Supabase rejects the token', async () => {
    vi.mocked(supabase.auth.signInWithIdToken).mockResolvedValue({
      data: {},
      error: new Error('Nonces mismatch'),
    } as never);
    setNonce('raw-nonce');
    renderAt('#credential=google-id-token');

    expect(await screen.findByRole('alert')).toHaveTextContent(/couldn’t sign you in with Google/);
  });

  it('says it is signing in while it waits', () => {
    vi.mocked(supabase.auth.signInWithIdToken).mockReturnValue(new Promise(() => {}) as never);
    setNonce('raw-nonce');
    renderAt('#credential=google-id-token');

    expect(screen.getByRole('heading', { name: 'Signing you in…' })).toBeInTheDocument();
  });
});
