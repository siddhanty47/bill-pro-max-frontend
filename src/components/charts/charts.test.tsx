import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import BarLineChartDefault, { BarLineChart } from './BarLineChart';
import LineChartDefault, { LineChart } from './LineChart';
import { ChartTooltip } from './ChartTooltip';
import type { SeriesPoint } from '../../types';

const SIZE = { width: 600, height: 240 };
const money = (n: number) => `₹${n}`;
const billing: SeriesPoint[] = [
  { t: '2025-09-01', billed: 100, collected: 80 },
  { t: '2025-10-01', billed: 200, collected: 150 },
  { t: '2025-11-01', billed: 300, collected: 250 },
];

describe('BarLineChart', () => {
  it('exports default and named for React.lazy', () => {
    expect(BarLineChartDefault).toBe(BarLineChart);
  });

  it('renders one bar per point, the legend and month tick labels', () => {
    const { container } = render(
      <BarLineChart
        size={SIZE}
        data={billing}
        bucket="month"
        bars={[{ key: 'billed', label: 'Billed' }]}
        line={{ key: 'collected', label: 'Collected' }}
        format={money}
        ariaLabel="Billed vs collected: ₹600 billed"
      />
    );
    expect(
      screen.getByRole('img', { name: 'Billed vs collected: ₹600 billed' })
    ).toBeInTheDocument();
    expect(container.querySelectorAll('.recharts-bar-rectangle')).toHaveLength(3);
    expect(screen.getByText('Billed')).toBeInTheDocument();
    expect(screen.getByText('Collected')).toBeInTheDocument();
    expect(screen.getByText('Nov 25')).toBeInTheDocument();
  });

  it('draws two bar series side by side, and a zero line when a value is below zero', () => {
    const profit: SeriesPoint[] = [
      { t: '2025-10-01', billed: 200, costs: 120, profit: 80 },
      { t: '2025-11-01', billed: 100, costs: 150, profit: -50 },
    ];
    const { container } = render(
      <BarLineChart
        size={SIZE}
        data={profit}
        bucket="month"
        bars={[
          { key: 'billed', label: 'Billed', tone: 'neutral' },
          { key: 'costs', label: 'Costs', tone: 'negative' },
        ]}
        line={{ key: 'profit', label: 'Profit', tone: 'positive' }}
        format={money}
        ariaLabel="Profit"
      />
    );
    expect(container.querySelectorAll('.recharts-bar-rectangle')).toHaveLength(4);
    expect(screen.getByText('Costs')).toBeInTheDocument();
    expect(container.querySelector('.recharts-reference-line')).not.toBeNull();
  });

  it('draws no zero line when every value is zero or more', () => {
    const { container } = render(
      <BarLineChart
        size={SIZE}
        data={billing}
        bucket="month"
        bars={[{ key: 'billed', label: 'Billed' }]}
        line={{ key: 'collected', label: 'Collected' }}
        format={money}
        ariaLabel="Billing"
      />
    );
    expect(container.querySelector('.recharts-reference-line')).toBeNull();
  });
});

describe('LineChart', () => {
  it('exports default and named for React.lazy', () => {
    expect(LineChartDefault).toBe(LineChart);
  });

  it('renders the line and day tick labels', () => {
    const { container } = render(
      <LineChart
        size={SIZE}
        data={[
          { t: '2025-11-16', pct: 40 },
          { t: '2025-11-23', pct: 55 },
        ]}
        bucket="week"
        y={{ key: 'pct', label: 'Utilization' }}
        domain={[0, 100]}
        format={n => `${n}%`}
        ariaLabel="Stock on rent %"
      />
    );
    expect(screen.getByRole('img', { name: 'Stock on rent %' })).toBeInTheDocument();
    expect(container.querySelector('.recharts-line-curve')).not.toBeNull();
    expect(screen.getByText('23 Nov')).toBeInTheDocument();
    expect(screen.getByText('100%')).toBeInTheDocument();
  });
});

describe('ChartTooltip', () => {
  it('shows the full date and a formatted value per series', () => {
    render(
      <ChartTooltip
        active
        label="2025-11-23"
        bucket="week"
        format={money}
        payload={[{ dataKey: 'billed', name: 'Billed', value: 300 }]}
      />
    );
    expect(screen.getByText('Week of 23 Nov 2025')).toBeInTheDocument();
    expect(screen.getByText('Billed')).toBeInTheDocument();
    expect(screen.getByText('₹300')).toBeInTheDocument();
  });

  it('renders nothing when inactive or empty', () => {
    const { container } = render(
      <ChartTooltip active={false} bucket="day" format={money} payload={[]} />
    );
    expect(container).toBeEmptyDOMElement();
  });
});

describe('custom x labels, dots and a reference line', () => {
  const years: SeriesPoint[] = [{ t: '2026-04-01', pct: 46 }];
  const fy = (t: string) => `FY ${t.slice(2, 4)}`;

  it('BarLineChart labels ticks with tickFormat and marks a lone point', () => {
    const { container } = render(
      <BarLineChart
        size={SIZE}
        data={[{ t: '2026-04-01', billed: 100, profit: 40 }]}
        bucket="month"
        tickFormat={fy}
        bars={[{ key: 'billed', label: 'Billed' }]}
        line={{ key: 'profit', label: 'Profit' }}
        format={money}
        ariaLabel="Yearly"
      />
    );
    expect(screen.getByText('FY 26')).toBeInTheDocument();
    expect(container.querySelectorAll('.recharts-line-dot').length).toBeGreaterThan(0);
  });

  it('LineChart draws a dashed reference line with its label, and gaps for missing points', () => {
    const { container } = render(
      <LineChart
        size={SIZE}
        data={[
          { t: '2026-04-01', pct: 40 },
          { t: '2026-05-01', pct: null as unknown as number },
          { t: '2026-06-01', pct: -10 },
        ]}
        bucket="month"
        y={{ key: 'pct', label: 'Profit %' }}
        reference={{ y: 15, label: 'Average 15%' }}
        format={n => `${n}%`}
        ariaLabel="Profit %"
      />
    );
    expect(screen.getByText('Average 15%')).toBeInTheDocument();
    // the reference line plus a zero line for the month below zero
    expect(container.querySelectorAll('.recharts-reference-line')).toHaveLength(2);
  });

  it('LineChart uses tickFormat for ticks', () => {
    render(
      <LineChart
        size={SIZE}
        data={years}
        bucket="month"
        tickFormat={fy}
        y={{ key: 'pct', label: 'Profit %' }}
        format={n => `${n}%`}
        ariaLabel="Profit % by year"
      />
    );
    expect(screen.getByText('FY 26')).toBeInTheDocument();
  });

  it('ChartTooltip uses labelFormat for its heading', () => {
    render(
      <ChartTooltip
        active
        label="2026-04-01"
        bucket="month"
        labelFormat={fy}
        format={money}
        payload={[{ dataKey: 'billed', name: 'Billed', value: 300 }]}
      />
    );
    expect(screen.getByText('FY 26')).toBeInTheDocument();
  });
});
