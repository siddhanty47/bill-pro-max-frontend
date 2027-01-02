import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import { delay, http } from 'msw';
import { Route, Routes, useLocation } from 'react-router-dom';
import { PhoneHome } from './PhoneHome';
import { HomeHero } from './HomeHero';
import { GlanceTiles } from './GlanceTiles';
import { NeedsAttention } from './NeedsAttention';
import { PhoneHomeSkeleton, DesktopDashboardSkeleton } from './HomeSkeleton';
import { istMonthStart } from './homeMetrics';
import { renderWithProviders, signedIn } from '../../../test/render';
import { actAs } from '../../../test/role';
import { server } from '../../../test/msw/server';
import { apiUrl, ok } from '../../../test/msw/handlers';
import type { DashboardSummary, LastMonth, NavCounts } from '../../../types';

vi.mock('../../../components/charts/BarLineChart', () => ({
  default: ({ ariaLabel }: { ariaLabel: string }) => <div role="img" aria-label={ariaLabel} />,
}));
vi.mock('../../../components/charts/LineChart', () => ({
  default: ({ ariaLabel }: { ariaLabel: string }) => <div role="img" aria-label={ariaLabel} />,
}));

const lastMonth: LastMonth = {
  billed: { value: 1390000, previous: 1460000 },
  collected: { value: 1080000, previous: 1690000 },
  profit: { value: 892000, previous: 960000 },
  cashKept: { value: -50000, previous: 175000 },
  stockBought: 350000,
};

const summary: DashboardSummary = {
  lastMonth,
  profitFy: { from: '2026-04-01', billed: 10000000, profit: 6900000 },
  collectionRate12m: 92.6,
  aging: {
    buckets: [
      { key: '0-30', amount: 900000 },
      { key: '31-60', amount: 400000 },
      { key: '61-90', amount: 200000 },
      { key: '90+', amount: 100000 },
    ],
    total: 1600000,
    advances: 0,
  },
  onRentPct: 63.6,
  rentPerDay: 4800,
  activeSites: 12,
  collectedThisMonth: { value: 1, previous: 1 },
};

const months = (key: string) =>
  Array.from({ length: 13 }, (_, i) => ({ t: istMonthStart(i - 12), [key]: (i + 1) * 1000 }));

function api(counts: NavCounts = {}, wait = false) {
  const requested: string[] = [];
  server.use(
    http.get(apiUrl('/businesses/biz-1/dashboard/nav-counts'), () => ok(counts)),
    http.get(apiUrl('/businesses/biz-1/dashboard/month-to-date'), () =>
      ok({ from: '2026-12-01', to: '2026-12-21', amount: 420000, failedSites: 0 })
    ),
    http.get(apiUrl('/businesses/biz-1/dashboard/series'), async ({ request }) => {
      const q = new URL(request.url).searchParams;
      const metric = q.get('metric')!;
      requested.push(`${metric}:${q.get('range')}`);
      if (wait) await delay('infinite');
      const key = { profit: 'profit', billing: 'billed', cash: 'kept' }[metric] ?? 'pct';
      return ok({ metric, range: q.get('range'), bucket: 'month', points: months(key) });
    })
  );
  return requested;
}

function Where() {
  return <div data-testid="where">{useLocation().pathname + useLocation().search}</div>;
}

const renderAt = (ui: React.ReactElement) =>
  renderWithProviders(
    <Routes>
      <Route path="/" element={ui} />
      <Route path="*" element={<Where />} />
    </Routes>,
    { preloadedState: signedIn() }
  );

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe('HomeHero', () => {
  const hero = (onDetails = vi.fn()) =>
    renderAt(
      <HomeHero
        businessId="biz-1"
        lastMonth={lastMonth}
        profitFy={summary.profitFy}
        collectionRate={92.6}
        onDetails={onDetails}
      />
    );

  it('shows last month’s profit, its change, margin and a 12-month sparkline', async () => {
    api();
    hero();
    expect(screen.getByText(/^Profit in /)).toBeInTheDocument();
    expect(screen.getByText('₹8.92L')).toBeInTheDocument();
    expect(screen.getByText(/7% vs/).closest('[data-tone]')).toHaveAttribute(
      'data-tone',
      'negative'
    );
    expect(screen.getByText('64% of billing · 69% in FY 26-27')).toBeInTheDocument();
    expect(await screen.findByRole('img', { name: 'Profit, last 12 months' })).toBeInTheDocument();
  });

  it('shows a skeleton while the trend loads', () => {
    api({}, true);
    const { container } = hero();
    expect(container.querySelector('[class*="sparkSkeleton"]')).toBeInTheDocument();
  });

  it('switches metric, remembers it and fetches only that series', async () => {
    const requested = api();
    const { user } = hero();
    await user.click(screen.getByRole('radio', { name: 'Collected' }));
    expect(screen.getByText('₹10.8L')).toBeInTheDocument();
    expect(screen.getByText('93% of billing collected in 12 months')).toBeInTheDocument();
    expect(localStorage.getItem('bpm.home.metric')).toBe('collected');
    await screen.findByRole('img', { name: 'Collected, last 12 months' });
    expect(requested).toEqual(['profit:1Y', 'billing:1Y']);
  });

  it('shows the running bill for billed', async () => {
    api();
    const { user } = hero();
    await user.click(screen.getByRole('radio', { name: 'Billed' }));
    expect(await screen.findByText(/₹4.2L running in/)).toBeInTheDocument();
  });

  it('colours a loss red and says what went into stock', async () => {
    api();
    const { user } = hero();
    await user.click(screen.getByRole('radio', { name: 'Cash kept' }));
    expect(screen.getByText('-₹50k').closest('p')?.className).toMatch(/negative/);
    expect(screen.getByText('After ₹3.5L spent on new stock')).toBeInTheDocument();
    expect(await screen.findByRole('img', { name: 'Cash kept, last 12 months' })).toHaveClass(
      'danger'
    );
  });

  it('opens the details tab of the metric', async () => {
    api();
    const onDetails = vi.fn();
    const { user } = hero(onDetails);
    await user.click(screen.getByRole('radio', { name: 'Billed' }));
    await user.click(screen.getByRole('button', { name: 'Details' }));
    expect(onDetails).toHaveBeenCalledWith('collect');
  });
});

describe('NeedsAttention', () => {
  it('lists only what is waiting and opens each list', async () => {
    api({ notBilledLastMonth: 11, overdueBills: 170, draftChallans: 0, draftNotes: 2 });
    const { user } = renderAt(<NeedsAttention businessId="biz-1" />);
    const list = await screen.findByRole('list', { name: 'Needs attention' });
    const rows = within(list).getAllByRole('button');
    expect(rows.map(r => r.textContent)).toEqual([
      expect.stringMatching(/^Not billed for \w+11 to bill/),
      expect.stringMatching(/^Overdue bills170/),
      expect.stringMatching(/^Draft notes2/),
    ]);
    await user.click(rows[1]);
    expect(screen.getByTestId('where')).toHaveTextContent('/bills?status=overdue');
  });

  it('opens Not billed for last month', async () => {
    api({ notBilledLastMonth: 1, draftChallans: 3 });
    const { user } = renderAt(<NeedsAttention businessId="biz-1" />);
    await user.click(await screen.findByRole('button', { name: /Not billed for/ }));
    expect(screen.getByTestId('where')).toHaveTextContent(
      /\/bills\?tab=not-billed&month=\d{4}-\d{2}/
    );
  });

  it('opens draft challans', async () => {
    api({ draftChallans: 3 });
    const { user } = renderAt(<NeedsAttention businessId="biz-1" />);
    await user.click(await screen.findByRole('button', { name: /Draft challans/ }));
    expect(screen.getByTestId('where')).toHaveTextContent('/challans');
  });

  it('is gone when nothing is waiting', async () => {
    api({ overdueBills: 0 });
    const { container } = renderAt(<NeedsAttention businessId="biz-1" />);
    await new Promise(r => setTimeout(r, 50));
    expect(container.querySelector('ul')).toBeNull();
  });
});

describe('GlanceTiles', () => {
  it('shows what is owed and stock on rent, and opens their tabs', async () => {
    const onOpen = vi.fn();
    const { user } = renderAt(
      <GlanceTiles
        aging={summary.aging}
        collectionRate={92.6}
        onRentPct={63.6}
        rentPerDay={4800}
        activeSites={1}
        onOpen={onOpen}
      />
    );
    const owed = screen.getByRole('button', { name: /To collect/ });
    expect(owed).toHaveTextContent('₹16L');
    expect(owed).toHaveTextContent('93% collected');
    const stock = screen.getByRole('button', { name: /Stock on rent/ });
    expect(stock).toHaveTextContent('64%');
    expect(stock).toHaveTextContent('₹4.8k a day · 1 site');
    await user.click(owed);
    await user.click(stock);
    expect(onOpen.mock.calls).toEqual([['collect'], ['stock']]);
  });

  it('renders nothing without either figure', () => {
    const { container } = renderAt(<GlanceTiles onOpen={vi.fn()} />);
    expect(container.querySelector('button')).toBeNull();
  });
});

describe('PhoneHome', () => {
  it('puts the headline first and the insight tabs last', async () => {
    api();
    renderAt(<PhoneHome businessId="biz-1" summary={summary} />);
    const tabs = screen.getByRole('tablist');
    expect(
      within(tabs)
        .getAllByRole('tab')
        .map(t => t.textContent)
    ).toEqual(['Profit', 'Cash', 'To collect', 'Stock']);
    expect(await screen.findByRole('heading', { name: 'Profit' })).toBeInTheDocument();
  });

  it('opens a tab from a glance tile and remembers it', async () => {
    api();
    const { user } = renderAt(<PhoneHome businessId="biz-1" summary={summary} />);
    await user.click(screen.getByRole('button', { name: /Stock on rent/ }));
    expect(screen.getByRole('tab', { name: 'Stock' })).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByRole('heading', { name: 'Stock at work' })).toBeInTheDocument();
    expect(localStorage.getItem('bpm.home.tab')).toBe('stock');
  });

  it('switches tabs from the tab row', async () => {
    api();
    const { user } = renderAt(<PhoneHome businessId="biz-1" summary={summary} />);
    await user.click(screen.getByRole('tab', { name: 'Cash' }));
    expect(await screen.findByRole('heading', { name: 'Cash in and out' })).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'To collect' }));
    expect(await screen.findByRole('heading', { name: 'Money to collect' })).toBeInTheDocument();
  });

  it('shows clients and spending in the Clients tab', async () => {
    api();
    localStorage.setItem('bpm.home.tab', 'clients');
    renderAt(
      <PhoneHome
        businessId="biz-1"
        summary={{
          topClients: [{ partyId: 'p1', name: 'Acme', billed12m: 100 }],
          otherClients: { count: 0, billed12m: 0 },
        }}
      />
    );
    expect(screen.getByRole('tab', { name: 'Clients' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('link', { name: 'Acme' })).toBeInTheDocument();
  });

  it('has no headline or tabs for a role that reads none of it', () => {
    api();
    renderAt(<PhoneHome businessId="biz-1" summary={{}} />);
    expect(screen.queryByRole('radiogroup')).toBeNull();
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.getByRole('list', { name: 'Quick actions' })).toBeInTheDocument();
  });
});

describe('the accountant', () => {
  it('gets money actions, and no draft challans to confirm', async () => {
    actAs('accountant');
    api({ draftChallans: 3, overdueBills: 2 });
    renderAt(<PhoneHome businessId="biz-1" summary={{}} />);
    const list = screen.getByRole('list', { name: 'Quick actions' });
    expect(
      within(list)
        .getAllByRole('button')
        .map(b => b.textContent)
    ).toEqual(['Bill', 'Payment', 'Expense', 'Purchase']);
    expect(await screen.findByText('Overdue bills')).toBeInTheDocument();
    expect(screen.queryByText('Draft challans')).not.toBeInTheDocument();
  });
});

describe('skeletons', () => {
  it('are one loading status each', () => {
    const { unmount } = renderAt(<PhoneHomeSkeleton />);
    expect(screen.getByRole('status', { name: 'Loading dashboard' })).toBeInTheDocument();
    unmount();
    renderAt(<DesktopDashboardSkeleton />);
    expect(screen.getByRole('status', { name: 'Loading dashboard' })).toBeInTheDocument();
  });
});
