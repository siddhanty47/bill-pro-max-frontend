import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { Route, Routes, useLocation } from 'react-router-dom';
import { DashboardPage } from './DashboardPage';
import { renderWithProviders, signedIn } from '../test/render';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';
import { PageTitleProvider } from '../components/shell/PageTitleContext';
import type { Business, DashboardMetric, DashboardSummary, SeriesPoint } from '../types';
import { PHONE_QUERY } from '../hooks/useMediaQuery';

// Recharts needs layout jsdom lacks: stand in a plain list of the values each chart gets.
vi.mock('../components/charts/BarLineChart', () => ({
  default: ({ ariaLabel }: { ariaLabel: string }) => <div role="img" aria-label={ariaLabel} />,
}));
vi.mock('../components/charts/LineChart', () => ({
  default: ({
    data,
    y,
    format,
    ariaLabel,
  }: {
    data: SeriesPoint[];
    y: { key: string };
    format: (n: number) => string;
    ariaLabel: string;
  }) => (
    <div data-testid={`line-${y.key}`} role="img" aria-label={ariaLabel}>
      {data.map(p => format(Number(p[y.key]))).join(',')}
    </div>
  ),
}));

const business = { _id: 'biz-1', name: 'Patel Scaffold Co.' } as Business;

const fullSummary: DashboardSummary = {
  billedThisMonth: { value: 420000, previous: 375000 },
  billedLastMonth: { value: 1460000, previous: 1390000 },
  collectedThisMonth: { value: 300000, previous: 312500 },
  paidOutThisMonth: { value: 0, previous: 0 },
  avgDaysToPay: 41.2,
  aging: {
    buckets: [
      { key: '0-30', amount: 949000 },
      { key: '31-60', amount: 438000 },
      { key: '61-90', amount: 255000 },
      { key: '90+', amount: 182000 },
    ],
    total: 1824000,
    advances: 0,
  },
  onRentPct: 63.6,
  activeSites: 12,
  rentPerDay: 4800,
  lastMonth: {
    billed: { value: 1460000, previous: 1390000 },
    collected: { value: 1320000, previous: 1210000 },
    profit: { value: 745000, previous: 702000 },
    cashKept: { value: 310000, previous: 280000 },
    stockBought: 350000,
  },
  collectionRate12m: 93,
  salariesIncluded: true,
  depositsHeld: { amount: 0, parties: 0 },
};

const series: Record<DashboardMetric, SeriesPoint[]> = {
  billing: [{ t: '2026-11-01', billed: 1460000, collected: 1320000 }],
  utilization: [{ t: '2026-11-16', pct: 60, atSites: 60, total: 100 }],
  steel: [],
  profit: [{ t: '2026-11-01', billed: 1460000, running: 665000, wear: 50000, profit: 745000 }],
  cash: [{ t: '2026-11-01', in: 1320000, out: 1010000, kept: 310000, stockBought: 350000 }],
};

function useApi({
  businesses = [business],
  summary = fullSummary,
}: { businesses?: Business[]; summary?: DashboardSummary | null } = {}) {
  const requested: string[] = [];
  server.use(
    http.get(apiUrl('/businesses'), () => ok(businesses)),
    http.get(apiUrl('/businesses/biz-1/dashboard/summary'), () =>
      summary ? ok(summary) : HttpResponse.json({ success: false }, { status: 500 })
    ),
    http.get(apiUrl('/businesses/biz-1/dashboard/month-to-date'), () =>
      ok({ from: '2026-12-01', to: '2026-12-21', amount: 420000, failedSites: 0 })
    ),
    http.get(apiUrl('/businesses/biz-1/dashboard/series'), ({ request }) => {
      const q = new URL(request.url).searchParams;
      const metric = q.get('metric') as DashboardMetric;
      requested.push(metric);
      return ok({ metric, range: q.get('range'), bucket: 'month', points: series[metric] });
    })
  );
  return requested;
}

function Where() {
  return <div data-testid="where">{useLocation().pathname}</div>;
}

function renderPage(state = signedIn()) {
  return renderWithProviders(
    <Routes>
      <Route path="/" element={<DashboardPage />} />
      <Route path="*" element={<Where />} />
    </Routes>,
    { preloadedState: state }
  );
}

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe('DashboardPage', () => {
  it('shows a loading skeleton', () => {
    useApi();
    renderPage();
    expect(screen.getByRole('status', { name: 'Loading dashboard' })).toBeInTheDocument();
  });

  it('titles the page with the current business name, without a welcome line', async () => {
    useApi();
    renderPage();
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Patel Scaffold Co.' })
    ).toBeInTheDocument();
    expect(screen.queryByText(/Welcome to/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Add business/ })).toBeInTheDocument();
  });

  it('opens the first business when the one last used is gone (deleted)', async () => {
    useApi({ businesses: [{ _id: 'biz-9', name: 'Other Co' } as Business] });
    server.use(http.get(apiUrl('/businesses/biz-9/dashboard/summary'), () => ok({})));
    const { store } = renderPage();
    const heading = await screen.findByRole('heading', { level: 1 });
    expect(await within(heading).findByRole('button', { name: 'Other Co' })).toBeInTheDocument();
    expect(store.getState().auth.currentBusinessId).toBe('biz-9');
  });

  it('switches business from the title menu and adds one from it', async () => {
    useApi({ businesses: [business, { _id: 'biz-2', name: 'Sharma Shuttering' } as Business] });
    server.use(http.get(apiUrl('/businesses/biz-2/dashboard/summary'), () => ok({})));
    const { user, store } = renderPage();
    const heading = await screen.findByRole('heading', { level: 1 });
    await user.click(within(heading).getByRole('button', { name: 'Patel Scaffold Co.' }));
    await user.click(screen.getByRole('menuitem', { name: 'Add business' }));
    expect(screen.getByRole('dialog', { name: 'Create new business' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    await user.click(within(heading).getByRole('button', { name: 'Patel Scaffold Co.' }));
    await user.click(screen.getByRole('menuitem', { name: 'Sharma Shuttering' }));
    expect(store.getState().auth.currentBusinessId).toBe('biz-2');
  });

  it('shows the headline numbers, then profit, cash, money to collect and stock at work', async () => {
    const requested = useApi();
    renderPage();
    const sections = await screen.findAllByRole('heading', { level: 2 });
    expect(sections.map(h => h.textContent)).toEqual([
      'Profit',
      'Profit %',
      'Cash in and out',
      'Money to collect',
      'Stock at work',
    ]);
    expect(screen.getAllByText('₹7.45L').length).toBeGreaterThan(0);
    expect(screen.getByText(/Profit · /)).toBeInTheDocument();
    await waitFor(() =>
      expect(new Set(requested)).toEqual(new Set(['profit', 'cash', 'billing', 'utilization']))
    );
  });

  it('has none of the old panels: steel price, stock table, who owes most, overdue bills', async () => {
    useApi();
    renderPage();
    await screen.findByRole('heading', { name: 'Profit' });
    expect(screen.queryByText('Steel price index')).not.toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Overdue bills' })).not.toBeInTheDocument();
    expect(screen.queryByText('Running bill this month')).not.toBeInTheDocument();
  });

  it('shows only what the role can read', async () => {
    const requested = useApi({
      summary: { onRentPct: 40, activeSites: 2, rentPerDay: 900 },
    });
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Stock at work' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Profit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Cash in and out' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Money to collect' })).not.toBeInTheDocument();
    await waitFor(() => expect(requested).toContain('utilization'));
    expect(requested).not.toContain('profit');
    expect(requested).not.toContain('cash');
  });

  it('shows top clients beside income and spending, and no expenses card', async () => {
    useApi({
      summary: {
        ...fullSummary,
        topClients: [{ partyId: 'p1', name: 'Mehta Builders', billed12m: 300000 }],
        otherClients: { count: 0, billed12m: 0 },
        incomeSplit: { rent: 250000, transport: 40000, damage: 10000 },
        spendingLastMonth: { payouts: 1000, stock: 0, entries: 0 },
        expenses: {
          purchases: 190000,
          payouts: 150000,
          entries: 0,
          total: 340000,
          lastMonthTotal: 300000,
          recent: [],
        },
      },
    });
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Top clients' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Income and spending' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Expenses' })).not.toBeInTheDocument();
  });

  it('shows an error with retry when the summary fails', async () => {
    useApi({ summary: null });
    renderPage();
    expect(await screen.findByRole('button', { name: /try again|retry/i })).toBeInTheDocument();
  });

  it('opens the business modal from Add business and says so on success', async () => {
    useApi();
    server.use(http.post(apiUrl('/businesses'), () => ok(business)));
    const { user } = renderPage();
    await user.click(await screen.findByRole('button', { name: /Add business/ }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(/Business name/), 'New Co');
    await user.click(within(dialog).getByRole('button', { name: /create|save/i }));
    expect(await screen.findByText(/^Business created/)).toBeInTheDocument();
  });

  it('shows the error message when creation fails', async () => {
    useApi();
    server.use(
      http.post(apiUrl('/businesses'), () =>
        HttpResponse.json({ success: false, message: 'Nope' }, { status: 400 })
      )
    );
    const { user } = renderPage();
    await user.click(await screen.findByRole('button', { name: /Add business/ }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(/Business name/), 'New Co');
    await user.click(within(dialog).getByRole('button', { name: /create|save/i }));
    expect(await screen.findByText('Nope')).toBeInTheDocument();
  });

  it('with no businesses, shows an empty state that opens the create modal', async () => {
    useApi({ businesses: [] });
    const { user } = renderPage(signedIn(''));
    expect(await screen.findByText('No businesses yet')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Create business/ }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });
});

describe('DashboardPage on phones', () => {
  const setPhone = (phone: boolean) =>
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({
        matches: phone && query === PHONE_QUERY,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }))
    );
  afterEach(() => vi.unstubAllGlobals());

  it('shows the phone Home: headline number, quick actions and insights', async () => {
    setPhone(true);
    useApi();
    const { user } = renderPage();
    expect(await screen.findByRole('radiogroup', { name: 'Headline number' })).toBeInTheDocument();
    // Scoped to the headline: the Insights chart shows the same figure once its data loads
    const hero = screen.getByRole('region', { name: /^Profit in / });
    expect(within(hero).getByText('₹7.45L')).toBeInTheDocument();
    const quick = screen.getByRole('list', { name: 'Quick actions' });
    expect(
      within(quick)
        .getAllByRole('button')
        .map(b => b.textContent)
    ).toEqual(['Delivery', 'Return', 'Bill', 'Payment']);
    expect(screen.getByRole('heading', { name: 'Insights' })).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Shortcuts' })).not.toBeInTheDocument();
    await user.click(within(quick).getByRole('button', { name: 'Bill' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/bills');
  });

  it('shows a loading skeleton on phones', () => {
    setPhone(true);
    useApi();
    renderPage();
    expect(screen.getByRole('status', { name: 'Loading dashboard' })).toBeInTheDocument();
  });

  it('shows the open business as a slim row above the headline in the phone shell', async () => {
    setPhone(true);
    useApi();
    renderWithProviders(
      <PageTitleProvider>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
        </Routes>
      </PageTitleProvider>,
      { preloadedState: signedIn() }
    );
    const hero = await screen.findByRole('radiogroup', { name: 'Headline number' });
    const card = screen.getByRole('button', { name: /Patel Scaffold Co\./ });
    expect(card).not.toHaveTextContent('Business');
    expect(card.compareDocumentPosition(hero) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('shows the error with retry on phones', async () => {
    setPhone(true);
    useApi({ summary: null });
    renderPage();
    expect(await screen.findByRole('button', { name: /try again/i })).toBeInTheDocument();
  });

  it('keeps the full dashboard on desktop', async () => {
    setPhone(false);
    useApi();
    renderPage();
    await screen.findByRole('heading', { name: 'Patel Scaffold Co.' });
    expect(screen.queryByRole('list', { name: 'Quick actions' })).not.toBeInTheDocument();
    expect(screen.queryByRole('radiogroup', { name: 'Headline number' })).not.toBeInTheDocument();
  });

  it('opens Create new business from ?new=business and has no Add business button on phones', async () => {
    setPhone(true);
    useApi();
    renderWithProviders(
      <Routes>
        <Route path="/" element={<DashboardPage />} />
      </Routes>,
      { preloadedState: signedIn(), route: '/?new=business' }
    );
    expect(await screen.findByRole('dialog', { name: 'Create new business' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add business/ })).not.toBeInTheDocument();
  });
});
