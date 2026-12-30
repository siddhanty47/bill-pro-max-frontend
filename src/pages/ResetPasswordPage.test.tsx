import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { ResetPasswordPage } from './ResetPasswordPage';
import { updatePassword } from '../api/authApi';
import { resetLink } from '../lib/resetLink';
import { renderWithProviders, signedIn } from '../test/render';
import type { RootState } from '../store';

vi.mock('../api/authApi', async original => ({
  ...(await original<typeof import('../api/authApi')>()),
  updatePassword: vi.fn(),
}));
vi.mock('../lib/resetLink', () => ({ resetLink: vi.fn() }));

function setup(auth: Partial<RootState['auth']> = {}) {
  const base = signedIn().auth as RootState['auth'];
  return renderWithProviders(
    <Routes>
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/forgot-password" element={<p>ask for a link</p>} />
      <Route path="/" element={<p>home</p>} />
    </Routes>,
    { route: '/reset-password', preloadedState: { auth: { ...base, ...auth } } }
  );
}
const out = { isAuthenticated: false, token: null };

describe('ResetPasswordPage', () => {
  beforeEach(() => {
    vi.mocked(updatePassword).mockReset();
    vi.mocked(resetLink).mockReturnValue('valid');
  });

  it('saves the new password and opens the app', async () => {
    const { user } = setup();
    await user.type(screen.getByLabelText('New password'), 'secret1');
    await user.type(screen.getByLabelText('New password again'), 'secret2');
    await user.click(screen.getByRole('button', { name: 'Save password' }));
    expect(await screen.findByText('The two passwords are not the same')).toBeInTheDocument();
    expect(updatePassword).not.toHaveBeenCalled();

    await user.clear(screen.getByLabelText('New password again'));
    await user.type(screen.getByLabelText('New password again'), 'secret1');
    await user.click(screen.getByRole('button', { name: 'Save password' }));
    expect(await screen.findByText('home')).toBeInTheDocument();
    expect(updatePassword).toHaveBeenCalledWith('secret1');
    expect(screen.getByText('Password saved')).toBeInTheDocument();
  });

  it('shows why the password was refused and stays', async () => {
    vi.mocked(updatePassword).mockRejectedValue(new Error('Use a different password'));
    const { user } = setup();
    await user.type(screen.getByLabelText('New password'), 'secret1');
    await user.type(screen.getByLabelText('New password again'), 'secret1');
    await user.click(screen.getByRole('button', { name: 'Save password' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Use a different password');
  });

  it('waits while the link is checked', () => {
    setup({ ...out, isLoading: true });
    expect(screen.getByRole('status')).toHaveTextContent('Checking your link');
  });

  it('an expired link offers a new one, even to someone already signed in', () => {
    vi.mocked(resetLink).mockReturnValue('expired');
    setup();
    expect(screen.getByRole('heading', { name: 'This link no longer works' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Send a new link' })).toHaveAttribute(
      'href',
      '/forgot-password'
    );
  });

  it('a link that did not sign the user in counts as expired', () => {
    setup(out);
    expect(screen.getByRole('link', { name: 'Send a new link' })).toBeInTheDocument();
  });

  it('opened without a link, signed out: asks for the email first', () => {
    vi.mocked(resetLink).mockReturnValue(null);
    setup(out);
    expect(screen.getByText('ask for a link')).toBeInTheDocument();
  });
});
