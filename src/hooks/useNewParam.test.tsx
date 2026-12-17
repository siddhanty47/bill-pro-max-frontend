import { render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { useNewParam } from './useNewParam';

function Probe({ onNew }: { onNew: (value: string) => void }) {
  useNewParam(onNew);
  const location = useLocation();
  return <p data-testid="search">{location.search}</p>;
}

function renderAt(url: string, onNew = vi.fn()) {
  render(
    <MemoryRouter initialEntries={[url]}>
      <Probe onNew={onNew} />
    </MemoryRouter>
  );
  return onNew;
}

describe('useNewParam', () => {
  it('calls onNew with the param value once', () => {
    const onNew = renderAt('/challans?new=delivery');
    expect(onNew).toHaveBeenCalledTimes(1);
    expect(onNew).toHaveBeenCalledWith('delivery');
  });

  it('clears the param after opening, keeping other params', () => {
    renderAt('/challans?status=draft&new=delivery');
    expect(screen.getByTestId('search')).toHaveTextContent('?status=draft');
  });

  it('does nothing without the param', () => {
    const onNew = renderAt('/challans?status=draft');
    expect(onNew).not.toHaveBeenCalled();
    expect(screen.getByTestId('search')).toHaveTextContent('?status=draft');
  });
});
