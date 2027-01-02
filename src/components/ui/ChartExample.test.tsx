import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ChartCard } from './ChartCard';
import { ChartExample } from './ChartExample';
import { EmptyState } from './EmptyState';

describe('ChartExample', () => {
  it.each([
    ['bars', 'rect', 6],
    ['line', 'path', 1],
    ['rows', 'rect', 3],
  ] as const)('draws %s, hidden from screen readers, with its two lines', (shape, tag, count) => {
    const { container } = render(
      <ChartExample shape={shape} what="What you billed" when="A bar for each month" />
    );
    expect(container.querySelectorAll(tag)).toHaveLength(count);
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByText('What you billed')).toBeInTheDocument();
    expect(screen.getByText('A bar for each month')).toBeInTheDocument();
  });

  it('stands in for the chart in a card', () => {
    render(
      <ChartCard title="Cash" empty={<ChartExample shape="bars" what="Money in" when="Later" />}>
        <p>The chart</p>
      </ChartCard>
    );
    expect(screen.getByText('Money in')).toBeInTheDocument();
    expect(screen.queryByText('The chart')).not.toBeInTheDocument();
  });
});

describe('EmptyState hint', () => {
  it('shows what the list is for', () => {
    render(<EmptyState title="No bills yet" hint="Rent for the days at site." />);
    expect(screen.getByText('Rent for the days at site.')).toBeInTheDocument();
  });
});
