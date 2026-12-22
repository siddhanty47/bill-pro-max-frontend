import { describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import { http } from 'msw';
import { MoneyToCollect } from './MoneyToCollect';
import { StockAtWork } from './StockAtWork';
import { renderWithProviders, signedIn } from '../../test/render';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';
import type { Aging } from '../../types';

vi.mock('../../components/charts/BarLineChart', () => ({
  default: ({ ariaLabel }: { ariaLabel: string }) => <div role="img" aria-label={ariaLabel} />,
}));
vi.mock('../../components/charts/LineChart', () => ({
  default: ({ ariaLabel }: { ariaLabel: string }) => <div role="img" aria-label={ariaLabel} />,
}));

const aging: Aging = {
  buckets: [
    { key: '0-30', amount: 949000 },
    { key: '31-60', amount: 438000 },
    { key: '61-90', amount: 255000 },
    { key: '90+', amount: 182000 },
  ],
  total: 1824000,
  advances: 0,
  supplierDues: 0,
};

function seriesApi() {
  server.use(
    http.get(apiUrl('/businesses/biz-1/dashboard/series'), ({ request }) => {
      const metric = new URL(request.url).searchParams.get('metric');
      return ok({ metric, range: '1Y', bucket: 'month', points: [] });
    })
  );
}
const render = (ui: React.ReactElement) => renderWithProviders(ui, { preloadedState: signedIn() });

describe('MoneyToCollect', () => {
  it('sums up what is owed, how much of billing came in and how fast', () => {
    seriesApi();
    render(
      <MoneyToCollect businessId="biz-1" aging={aging} collectionRate={93} avgDaysToPay={41.4} />
    );
    expect(screen.getByRole('heading', { name: 'Money to collect' })).toBeInTheDocument();
    const owed = screen.getByText('₹18.2L');
    expect(owed.closest('[class*="warning"]')).not.toBeNull();
    expect(screen.getByText('93%').closest('[class*="positive"]')).not.toBeNull();
    expect(screen.getByText(/41 days to get paid/)).toBeInTheDocument();
    expect(screen.getByText('₹1.82L').closest('[class*="negative"]')).not.toBeNull();
    expect(screen.getByText('₹2.55L').closest('[class*="warning"]')).not.toBeNull();
    expect(screen.getByRole('link', { name: 'Overdue bills →' })).toHaveAttribute(
      'href',
      '/bills?status=overdue'
    );
    expect(screen.getByRole('link', { name: 'Who owes most →' })).toHaveAttribute(
      'href',
      '/reports/outstanding-summary?run=1'
    );
  });

  it('colours a low collection rate and leaves out what it does not know', () => {
    seriesApi();
    render(
      <MoneyToCollect businessId="biz-1" aging={aging} collectionRate={70} avgDaysToPay={null} />
    );
    expect(screen.getByText('70%').closest('[class*="negative"]')).not.toBeNull();
    expect(screen.queryByText(/days to get paid/)).not.toBeInTheDocument();
  });

  it('is amber between 75% and 90%', () => {
    seriesApi();
    render(<MoneyToCollect businessId="biz-1" aging={aging} collectionRate={80} />);
    expect(screen.getByText('80%').closest('[class*="warning"]')).not.toBeNull();
  });
});

describe('StockAtWork', () => {
  it('sums up stock on rent, rent a day and active sites, with a link to all stock', () => {
    seriesApi();
    render(<StockAtWork businessId="biz-1" onRentPct={63.6} rentPerDay={4800} activeSites={12} />);
    expect(screen.getByRole('heading', { name: 'Stock at work' })).toBeInTheDocument();
    expect(
      screen.getByText(/64% on rent · ₹4.8k rent a day · 12 active sites/)
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'All stock →' })).toHaveAttribute('href', '/inventory');
  });
});

describe('StockAtWork return and top items', () => {
  const topItems = [
    { itemId: 'i1', name: 'Plate 3m', rent12m: 600000 },
    { itemId: 'i2', name: 'Prop 3m', rent12m: 250000 },
  ];

  it('shows what stock earns on its cost and the items that earned most', () => {
    seriesApi();
    render(
      <StockAtWork
        businessId="biz-1"
        onRentPct={64}
        stockReturn={{ rent12m: 1000000, stockValue: 2631579 }}
        topItems={topItems}
      />
    );
    expect(screen.getByText(/64% on rent · earns 38% of cost a year/)).toBeInTheDocument();
    expect(
      screen.getByText('Stock earns 38% of its cost a year · pays for itself in about 2 yr 8 mo')
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Top earning items · last 12 months' })
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Plate 3m' })).toHaveAttribute('href', '/inventory/i1');
    expect(screen.getByText('₹6L')).toBeInTheDocument();
    // share of all rent billed, not just of the listed items
    expect(screen.getByRole('img', { name: /Plate 3m 6,00,000 of 10,00,000/ })).toBeInTheDocument();
  });

  it('leaves out the return when stock has no cost, and shares bars among the listed items', () => {
    seriesApi();
    render(
      <StockAtWork businessId="biz-1" onRentPct={64} stockReturn={null} topItems={topItems} />
    );
    expect(screen.queryByText(/of its cost a year/)).not.toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Prop 3m 2,50,000 of 8,50,000/ })).toBeInTheDocument();
  });

  it('says so when no item earned rent', () => {
    seriesApi();
    render(<StockAtWork businessId="biz-1" onRentPct={0} topItems={[]} />);
    expect(screen.getByText('No rent billed in the last 12 months')).toBeInTheDocument();
  });
});

describe('Landscape sections', () => {
  const halves = (container: HTMLElement) => {
    const split = container.querySelector('[class*="split"]');
    expect(split).not.toBeNull();
    return Array.from(split!.children) as HTMLElement[];
  };

  it('puts money to collect beside its billed vs collected chart', async () => {
    seriesApi();
    const { container } = render(
      <MoneyToCollect businessId="biz-1" aging={aging} collectionRate={93} />
    );
    const [info, chart] = halves(container);
    expect(within(info).getByRole('list', { name: 'Outstanding by age' })).toBeInTheDocument();
    expect(await within(chart).findByText('Billed vs collected')).toBeInTheDocument();
  });

  it('puts stock at work beside its stock on rent chart', async () => {
    seriesApi();
    const { container } = render(
      <StockAtWork
        businessId="biz-1"
        onRentPct={64}
        topItems={[{ itemId: 'i1', name: 'Plate 3m', rent12m: 600000 }]}
      />
    );
    const [info, chart] = halves(container);
    expect(within(info).getByRole('link', { name: 'Plate 3m' })).toBeInTheDocument();
    expect(await within(chart).findByText('Stock on rent %')).toBeInTheDocument();
  });
});
