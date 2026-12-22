import { describe, expect, it, vi, afterEach } from 'vitest';
import { screen } from '@testing-library/react';
import { http } from 'msw';
import { HeadlineNumbers } from './HeadlineNumbers';
import { renderWithProviders, signedIn } from '../../test/render';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';
import type { LastMonth } from '../../types';

const lastMonth: LastMonth = {
  billed: { value: 1460000, previous: 1390000 },
  collected: { value: 1320000, previous: 1210000 },
  profit: { value: 745000, previous: 702000 },
  cashKept: { value: 310000, previous: 280000 },
  stockBought: 350000,
};

function show(over: Partial<LastMonth> = {}) {
  server.use(
    http.get(apiUrl('/businesses/biz-1/dashboard/month-to-date'), () =>
      ok({ from: '2026-12-01', to: '2026-12-21', amount: 420000, failedSites: 0 })
    )
  );
  return renderWithProviders(
    <HeadlineNumbers businessId="biz-1" lastMonth={{ ...lastMonth, ...over }} />,
    { preloadedState: signedIn() }
  );
}

afterEach(() => vi.useRealTimers());

describe('HeadlineNumbers', () => {
  it('shows last month short, with the exact amount on hover', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-21T06:30:00Z'));
    show();
    const profit = screen.getByText('₹7.45L');
    expect(profit).toHaveAttribute('title', '₹7,45,000');
    expect(screen.getByText('Profit · Nov')).toBeInTheDocument();
    expect(screen.getByText('Billed · Nov')).toBeInTheDocument();
    expect(screen.getByText('Collected · Nov')).toBeInTheDocument();
    expect(screen.getByText('Cash kept · Nov')).toBeInTheDocument();
    expect(screen.getByText('₹14.6L')).toBeInTheDocument();
    expect(screen.getByText(/51% of billing/)).toBeInTheDocument();
    expect(screen.getByText('after ₹3.5L spent on new stock')).toBeInTheDocument();
    expect(await screen.findByText('₹4.2L running in Dec')).toBeInTheDocument();
  });

  it('shows a loss in the negative colour, and no stock note when none was bought', () => {
    show({
      profit: { value: -50000, previous: 10000 },
      cashKept: { value: -1000, previous: 0 },
      stockBought: 0,
    });
    expect(screen.getByText('-₹50k').closest('[class*="tone-negative"]')).not.toBeNull();
    expect(screen.getByText('-₹1k').closest('[class*="tone-negative"]')).not.toBeNull();
    expect(screen.queryByText(/spent on new stock/)).not.toBeInTheDocument();
  });

  it('shows profit and cash kept in the positive colour when above zero', () => {
    show();
    expect(screen.getByText('₹7.45L').closest('[class*="tone-positive"]')).not.toBeNull();
    expect(screen.getByText('₹14.6L').closest('[class*="tone-"]')).toBeNull();
  });

  it('adds the financial year so far to the profit note', () => {
    renderWithProviders(
      <HeadlineNumbers
        businessId="biz-1"
        lastMonth={lastMonth}
        profitFy={{ from: '2026-04-01', billed: 10000000, profit: 4600000 }}
      />,
      { preloadedState: signedIn() }
    );
    expect(screen.getByText(/51% of billing · 46% in FY 26-27/)).toBeInTheDocument();
  });

  it('leaves the year out when nothing was billed in it', () => {
    renderWithProviders(
      <HeadlineNumbers
        businessId="biz-1"
        lastMonth={lastMonth}
        profitFy={{ from: '2026-04-01', billed: 0, profit: -500 }}
      />,
      { preloadedState: signedIn() }
    );
    expect(screen.queryByText(/in FY/)).not.toBeInTheDocument();
  });
});
