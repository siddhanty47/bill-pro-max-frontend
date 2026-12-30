import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './ProtectedRoute';
import { renderWithProviders, signedIn } from '../test/render';

describe('ProtectedRoute', () => {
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
});
