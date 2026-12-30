import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { CoinChart, CoinLoader, CoinMark, CoinProgress } from './CoinLoader';
import { readCss } from '../../test/readCss';

const filled = (el: Element) => el.querySelectorAll('rect[data-filled="true"]').length;

describe('CoinLoader', () => {
  it('draws the ten coins of the brand mark, and six thicker ones inside a button', () => {
    const { container, rerender } = render(<CoinLoader size="lg" />);
    const stacks = () => [...container.querySelectorAll('g')].map(g => g.childElementCount);
    expect(stacks()).toEqual([2, 3, 5]);
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    rerender(<CoinLoader size="sm" className="x" />);
    expect(stacks()).toEqual([1, 2, 3]);
    expect(container.querySelector('svg')).toHaveClass('x');
  });

  it('waits before it shows, and stands still for people who ask for less motion', async () => {
    const css = await readCss('src/components/ui/CoinLoader.module.css');
    expect(css).toMatch(/animation: appear [^;]*var\(--loader-wait\) backwards/);
    expect(css).toMatch(/prefers-reduced-motion: reduce\)\s*\{[^@]*animation: none/);
  });

  it('draws a chart in coins', () => {
    const { container } = render(<CoinChart />);
    expect(container.querySelectorAll('g')).toHaveLength(7);
  });
});

describe('CoinMark', () => {
  it('stands still until pressed, then rolls once per press', () => {
    const { container, rerender } = render(<CoinMark rolls={0} size={24} />);
    const mark = () => container.querySelector('svg')!;
    expect(mark()).not.toHaveClass('once');
    rerender(<CoinMark rolls={1} size={24} />);
    const first = mark();
    expect(first).toHaveClass('once');
    rerender(<CoinMark rolls={2} size={24} />);
    expect(mark()).not.toBe(first); // starts again from the beginning
  });
});

describe('CoinProgress', () => {
  it('fills a coin for every tenth of the work', () => {
    const { rerender } = render(<CoinProgress value={0} max={8} label="Sending" />);
    const bar = screen.getByRole('progressbar', { name: 'Sending' });
    expect(filled(bar)).toBe(0);
    rerender(<CoinProgress value={4} max={8} label="Sending" />);
    expect(filled(bar)).toBe(5);
    expect(bar).toHaveAttribute('aria-valuenow', '4');
    rerender(<CoinProgress value={8} max={8} label="Sending" />);
    expect(filled(bar)).toBe(10);
  });

  it('is empty when there is nothing to do and never overfills', () => {
    const { rerender } = render(<CoinProgress value={2} max={0} label="P" />);
    const bar = screen.getByRole('progressbar');
    expect(filled(bar)).toBe(0);
    rerender(<CoinProgress value={9} max={4} label="P" />);
    expect(filled(bar)).toBe(10);
    expect(bar).toHaveAttribute('aria-valuenow', '4');
  });
});
