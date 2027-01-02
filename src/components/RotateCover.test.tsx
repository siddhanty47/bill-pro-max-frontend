import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SIDEWAYS_PHONE_QUERY } from '../hooks/useMediaQuery';
import { RotateCover } from './RotateCover';

function hold(sideways: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: sideways && query === SIDEWAYS_PHONE_QUERY,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

afterEach(() => vi.unstubAllGlobals());

describe('RotateCover', () => {
  it('asks to turn a sideways phone upright', () => {
    hold(true);
    render(<RotateCover />);
    expect(screen.getByRole('alert')).toHaveTextContent('Turn your phone upright');
  });

  it('shows nothing otherwise', () => {
    hold(false);
    const { container } = render(<RotateCover />);
    expect(container).toBeEmptyDOMElement();
  });
});
