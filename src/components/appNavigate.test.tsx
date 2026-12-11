import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { AppNavigateContext, useAppNavigate } from './appNavigate';
import { renderWithProviders } from '../test/render';

function Go() {
  const go = useAppNavigate();
  return (
    <button type="button" onClick={() => go('/bills')}>
      Go
    </button>
  );
}

describe('useAppNavigate', () => {
  it('uses the router by default', async () => {
    renderWithProviders(
      <Routes>
        <Route path="/" element={<Go />} />
        <Route path="/bills" element={<p>bills</p>} />
      </Routes>
    );
    await userEvent.click(screen.getByRole('button', { name: 'Go' }));
    expect(screen.getByText('bills')).toBeInTheDocument();
  });

  it('in AI mode a result opens in the frame', async () => {
    const toFrame = vi.fn();
    renderWithProviders(
      <AppNavigateContext.Provider value={toFrame}>
        <Routes>
          <Route path="/" element={<Go />} />
          <Route path="/bills" element={<p>bills</p>} />
        </Routes>
      </AppNavigateContext.Provider>
    );
    await userEvent.click(screen.getByRole('button', { name: 'Go' }));
    expect(toFrame).toHaveBeenCalledWith('/bills');
    expect(screen.queryByText('bills')).not.toBeInTheDocument();
  });
});
