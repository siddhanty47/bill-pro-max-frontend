import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './ProtectedRoute';
import { renderWithProviders, signedIn } from '../test/render';

describe('ProtectedRoute', () => {
  afterEach(() => vi.restoreAllMocks());

  it('shows the logo, not a blank screen, until we know who is signed in', () => {
    const state = signedIn();
    renderWithProviders(
      <Routes>
        <Route path="/" element={<ProtectedRoute>Inside</ProtectedRoute>} />
      </Routes>,
      { preloadedState: { ...state, auth: { ...state.auth!, isLoading: true } } }
    );
    expect(screen.getByRole('status', { name: 'Opening Bill Pro Max' })).toBeInTheDocument();
    expect(screen.queryByText('Inside')).not.toBeInTheDocument();
  });

  const open = (auth: object) => {
    const state = signedIn();
    return renderWithProviders(
      <Routes>
        <Route path="/" element={<ProtectedRoute>Inside</ProtectedRoute>} />
        <Route path="/login" element="Sign in page" />
      </Routes>,
      { preloadedState: { ...state, auth: { ...state.auth!, ...auth } } }
    );
  };
  const user = { _id: 'u1', name: 'Ravi' };

  it('offers another try when the account did not load, then opens the app', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementationOnce(async () => new Response('{}', { status: 409 }))
      .mockImplementationOnce(async () => new Response(JSON.stringify({ data: { user } })));
    const { user: person } = open({ syncFailed: true });
    expect(screen.getByRole('heading', { name: 'Your account did not load' })).toBeInTheDocument();
    expect(screen.queryByText('Inside')).not.toBeInTheDocument();

    await person.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Try again' })).toBeEnabled());
    await person.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Inside')).toBeInTheDocument();
  });

  it('lets the user log out instead', async () => {
    const { user: person } = open({ syncFailed: true });
    await person.click(screen.getByRole('button', { name: 'Log out' }));
    expect(await screen.findByText('Sign in page')).toBeInTheDocument();
  });

  it('keeps the app open when a later check fails, for example offline', () => {
    open({ syncFailed: true, user });
    expect(screen.getByText('Inside')).toBeInTheDocument();
  });
});
