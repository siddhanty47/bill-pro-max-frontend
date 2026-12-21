import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { FitAmount } from './FitAmount';

const proto = HTMLElement.prototype;
const original = {
  scroll: Object.getOwnPropertyDescriptor(proto, 'scrollWidth'),
  client: Object.getOwnPropertyDescriptor(proto, 'clientWidth'),
};

/** Pretend every element's content is `content` px wide in a `box` px box */
function widths(content: number, box: number) {
  Object.defineProperty(proto, 'scrollWidth', { configurable: true, get: () => content });
  Object.defineProperty(proto, 'clientWidth', { configurable: true, get: () => box });
}

/** Like the browser: the callback runs once when observing starts */
class FakeResizeObserver {
  private readonly callback: () => void;
  constructor(callback: () => void) {
    this.callback = callback;
  }
  observe() {
    this.callback();
  }
  disconnect() {}
}

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', FakeResizeObserver);
});

afterEach(() => {
  vi.unstubAllGlobals();
  if (original.scroll) Object.defineProperty(proto, 'scrollWidth', original.scroll);
  if (original.client) Object.defineProperty(proto, 'clientWidth', original.client);
});

describe('FitAmount', () => {
  it('shows the full amount when it fits', () => {
    widths(80, 100);
    render(<FitAmount value={123456789.5} />);
    expect(screen.getByTitle('₹12,34,56,789.50')).toHaveTextContent(/^₹12,34,56,789\.50/);
  });

  it('switches to the short form when the full amount would be cut off', () => {
    widths(200, 100);
    render(<FitAmount value={123456789.5} />);
    const amount = screen.getByTitle('₹12,34,56,789.50');
    expect(amount).toHaveTextContent(/^₹12\.3Cr/);
    expect(amount).toHaveAttribute('title', '₹12,34,56,789.50');
    expect(amount).toHaveAttribute('aria-label', '₹12,34,56,789.50');
  });

  it('keeps the full amount in the title when it fits too', () => {
    widths(80, 100);
    render(<FitAmount value={4000} />);
    expect(screen.getByTitle('₹4,000')).toHaveTextContent(/^₹4,000/);
  });

  it('shows the full amount where the box cannot be measured', () => {
    vi.unstubAllGlobals();
    vi.stubGlobal('ResizeObserver', undefined);
    widths(200, 100);
    render(<FitAmount value={500} />);
    expect(screen.getByTitle('₹500')).toHaveTextContent(/^₹500/);
  });
});
