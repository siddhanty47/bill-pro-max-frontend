import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Sparkline } from './Sparkline';
import { sparkPath } from './sparkPath';

describe('sparkPath', () => {
  it('spreads the points over the width and flips y (top = highest)', () => {
    expect(sparkPath([0, 10], 100, 20, 0)).toBe('M0,20 L100,0');
  });

  it('keeps padding above and below', () => {
    expect(sparkPath([0, 10], 100, 20, 2)).toBe('M0,18 L100,2');
  });

  it('draws a flat series across the middle', () => {
    expect(sparkPath([5, 5, 5], 100, 20, 0)).toBe('M0,10 L50,10 L100,10');
  });

  it('draws a single point as a flat line', () => {
    expect(sparkPath([7], 100, 20, 0)).toBe('M0,10 L100,10');
  });

  it('is empty with no points', () => {
    expect(sparkPath([], 100, 20, 0)).toBe('');
  });
});

describe('Sparkline', () => {
  it('is one image named by its label, with a line and a fill', () => {
    const { container } = render(<Sparkline values={[1, 3, 2]} label="Profit, last 12 months" />);
    const img = screen.getByRole('img', { name: 'Profit, last 12 months' });
    expect(img).toHaveClass('spark', 'accent');
    expect(container.querySelector('path.line')).toBeInTheDocument();
    expect(container.querySelector('path.area')).toBeInTheDocument();
  });

  it.each(['accent', 'danger', 'info'] as const)('takes the %s tone', tone => {
    render(<Sparkline values={[1, 2]} label="x" tone={tone} />);
    expect(screen.getByRole('img')).toHaveClass(tone);
  });

  it('marks a zero line when the series crosses zero', () => {
    const { container } = render(<Sparkline values={[-2, 4]} label="x" />);
    expect(container.querySelector('line.zero')).toBeInTheDocument();
  });

  it('has no zero line when every value is on one side', () => {
    const { container } = render(<Sparkline values={[2, 4]} label="x" />);
    expect(container.querySelector('line.zero')).toBeNull();
  });

  it('renders nothing with fewer than two points', () => {
    const { container } = render(<Sparkline values={[3]} label="x" />);
    expect(container.firstChild).toBeNull();
  });
});
