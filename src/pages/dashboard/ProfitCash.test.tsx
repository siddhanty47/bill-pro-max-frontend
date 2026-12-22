import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { http } from 'msw';
import { ProfitChart, CashChart } from './DashboardCharts';
import { renderWithProviders, signedIn } from '../../test/render';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';
import type { SeriesPoint } from '../../types';

vi.mock('../../components/charts/BarLineChart', () => ({
  default: ({
    data,
    bars,
    line,
    ariaLabel,
  }: {
    data: SeriesPoint[];
    bars: Array<{ key: string; label: string }>;
    line: { key: string; label: string };
    ariaLabel: string;
  }) => (
    <div role="img" aria-label={ariaLabel}>
      {bars.map(b => b.label).join('+')}|{line.label}|
      {data.map(p => bars.map(b => p[b.key]).join('/')).join(',')}
    </div>
  ),
}));

const profitPoints = [
  { t: '2026-10-01', billed: 1000000, running: 400000, wear: 50000, profit: 550000 },
  { t: '2026-11-01', billed: 1460000, running: 600000, wear: 50000, profit: 810000 },
];

function series(metric: string, body: Record<string, unknown>) {
  server.use(
    http.get(apiUrl('/businesses/biz-1/dashboard/series'), ({ request }) => {
      const q = new URL(request.url).searchParams;
      if (q.get('metric') !== metric) return undefined;
      return ok({ metric, range: q.get('range'), bucket: 'month', ...body });
    })
  );
}

const render = (ui: React.ReactElement) => renderWithProviders(ui, { preloadedState: signedIn() });

describe('ProfitChart', () => {
  it('heads with profit over the range and its share of billing; bars billed and costs', async () => {
    localStorage.clear();
    series('profit', { points: profitPoints, salariesIncluded: true, unvaluedItems: 0 });
    render(<ProfitChart businessId="biz-1" />);
    expect(await screen.findByText('₹13.6L')).toHaveAttribute('title', '₹13,60,000');
    expect(
      screen.getByText(/profit in the last 12 months · 55% of what you billed/)
    ).toBeInTheDocument();
    expect(screen.getByRole('img')).toHaveTextContent(
      'Billed+Costs|Profit|1000000/450000,1460000/650000'
    );
    expect(
      screen.getByText(/Costs are salaries, payouts and stock wear. Every purchase is stock/)
    ).toBeInTheDocument();
    expect(screen.queryByText(/Salaries not included/)).not.toBeInTheDocument();
  });

  it('says when salaries are left out and when items have no cost', async () => {
    series('profit', { points: profitPoints, salariesIncluded: false, unvaluedItems: 3 });
    render(<ProfitChart businessId="biz-1" />);
    expect(await screen.findByText(/Salaries not included\./)).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: '3 items have no cost, so their wear is not counted' })
    ).toHaveAttribute('href', '/inventory');
  });

  it('shows a loss in the negative colour', async () => {
    series('profit', {
      points: [{ t: '2026-11-01', billed: 100, running: 300, wear: 0, profit: -200 }],
      salariesIncluded: true,
      unvaluedItems: 0,
    });
    render(<ProfitChart businessId="biz-1" />);
    expect((await screen.findByText('-₹200')).closest('[class*="negative"]')).not.toBeNull();
  });
});

describe('CashChart', () => {
  it('heads with cash kept and money that went into new stock', async () => {
    localStorage.clear();
    series('cash', {
      points: [
        { t: '2026-10-01', in: 900000, out: 500000, kept: 400000, stockBought: 0 },
        { t: '2026-11-01', in: 1320000, out: 1010000, kept: 310000, stockBought: 350000 },
      ],
      salariesIncluded: true,
    });
    render(<CashChart businessId="biz-1" depositsHeld={250000} />);
    expect(await screen.findByText('₹7.1L')).toBeInTheDocument();
    expect(
      screen.getByText(/cash kept in the last 12 months · ₹3.5L went into new stock/)
    ).toBeInTheDocument();
    expect(screen.getByRole('img')).toHaveTextContent('Money in+Money out|Kept');
    expect(screen.getByText(/₹2.5L held as security deposits/)).toBeInTheDocument();
  });
});
