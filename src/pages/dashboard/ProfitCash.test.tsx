import { describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { ProfitSection, CashChart } from './DashboardCharts';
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

vi.mock('../../components/charts/LineChart', () => ({
  default: ({
    data,
    y,
    reference,
    ariaLabel,
  }: {
    data: SeriesPoint[];
    y: { key: string };
    reference?: { label: string };
    ariaLabel: string;
  }) => (
    <div role="img" aria-label={ariaLabel}>
      {data.map(p => `${p.t}=${String(p[y.key])}`).join(',')}|{reference?.label}
    </div>
  ),
}));

const profitPoints = [
  { t: '2026-10-01', billed: 1000000, running: 400000, wear: 50000, profit: 550000 },
  { t: '2026-11-01', billed: 1460000, running: 600000, wear: 50000, profit: 810000 },
];

const ranges: string[] = [];
function series(metric: string, body: Record<string, unknown>, byRange?: Record<string, unknown>) {
  server.use(
    http.get(apiUrl('/businesses/biz-1/dashboard/series'), ({ request }) => {
      const q = new URL(request.url).searchParams;
      if (q.get('metric') !== metric) return undefined;
      const range = q.get('range') ?? '';
      ranges.push(range);
      return ok({ metric, range, bucket: 'month', ...body, ...(byRange?.[range] ?? {}) });
    })
  );
}

const render = (ui: React.ReactElement) => renderWithProviders(ui, { preloadedState: signedIn() });

describe('ProfitSection: amount', () => {
  it('heads with profit over the range and its share of billing; bars billed and costs', async () => {
    localStorage.clear();
    series('profit', { points: profitPoints, salariesIncluded: true, unvaluedItems: 0 });
    render(<ProfitSection businessId="biz-1" />);
    expect(await screen.findByText('₹13.6L')).toHaveAttribute('title', '₹13,60,000');
    expect(
      screen.getByText(/profit in the last 12 months · 55% of what you billed/)
    ).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /^Profit:/ })).toHaveTextContent(
      'Billed+Costs|Profit|1000000/450000,1460000/650000'
    );
    expect(
      screen.getByText(/Costs are salaries, payouts and stock wear. Every purchase is stock/)
    ).toBeInTheDocument();
    expect(screen.queryByText(/Salaries not included/)).not.toBeInTheDocument();
  });

  it('says when salaries are left out and when items have no cost', async () => {
    series('profit', { points: profitPoints, salariesIncluded: false, unvaluedItems: 3 });
    render(<ProfitSection businessId="biz-1" />);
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
    render(<ProfitSection businessId="biz-1" />);
    expect((await screen.findByText('-₹200')).closest('[class*="negative"]')).not.toBeNull();
  });
});

describe('ProfitSection: profit %', () => {
  it('draws profit as a % of billing each month against the average for the range', async () => {
    localStorage.clear();
    series('profit', {
      points: [...profitPoints, { t: '2026-12-01', billed: 0, running: 10, wear: 5, profit: -15 }],
      salariesIncluded: true,
      unvaluedItems: 0,
    });
    render(<ProfitSection businessId="biz-1" />);
    expect(await screen.findByRole('heading', { name: 'Profit %' })).toBeInTheDocument();
    // 13,60,000 of 24,60,000; a month with no billing is a gap
    expect(await screen.findByText(/of billing in the last 12 months/)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /^Profit %/ })).toHaveTextContent(
      '2026-10-01=55,2026-11-01=55,2026-12-01=null|Average 55%'
    );
  });

  it('switches both cards to financial years together, and remembers it', async () => {
    localStorage.clear();
    ranges.length = 0;
    series(
      'profit',
      { points: profitPoints, salariesIncluded: true, unvaluedItems: 0 },
      {
        ALL: {
          points: [
            { t: '2025-05-01', billed: 0, running: 0, wear: 40000, profit: -40000 },
            ...profitPoints,
          ],
        },
      }
    );
    render(<ProfitSection businessId="biz-1" />);
    await screen.findByText(/profit in the last 12 months/);
    const switches = screen.getAllByRole('radiogroup', { name: 'Profit by' });
    expect(switches).toHaveLength(2);
    await userEvent.click(within(switches[0]).getByRole('radio', { name: 'Yearly' }));

    expect(
      await screen.findByText(/profit in FY 26-27 so far · 55% of what you billed/)
    ).toBeInTheDocument();
    expect(screen.getByText(/of billing in FY 26-27 so far/)).toBeInTheDocument();
    // the year with no billing (FY 25-26) is left out
    expect(screen.getByRole('img', { name: /^Profit %/ })).toHaveTextContent('2026-04-01=55|');
    expect(ranges).toContain('ALL');
    expect(screen.queryByRole('radio', { name: '6M' })).not.toBeInTheDocument();
    expect(
      within(screen.getAllByRole('radiogroup', { name: 'Profit by' })[1]).getByRole('radio', {
        name: 'Yearly',
      })
    ).toHaveAttribute('aria-checked', 'true');
    expect(localStorage.getItem('bpm.dash.profitView')).toBe('year');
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
