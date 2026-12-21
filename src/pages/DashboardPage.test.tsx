import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, within, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { Route, Routes, useLocation } from 'react-router-dom';
import { DashboardPage } from './DashboardPage';
import { renderWithProviders, signedIn } from '../test/render';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';
import { readCss } from '../test/readCss';
import { PageTitleProvider } from '../components/shell/PageTitleContext';
import { istMonthLabel } from './dashboard/dashboardFormat';
import type {
  Bill,
  Business,
  DashboardMetric,
  DashboardSummary,
  MonthToDate,
  Party,
  SeriesPoint,
  SeriesResponse,
} from '../types';

// Recharts needs layout jsdom lacks: stand in a plain list of the values each chart gets.
vi.mock('../components/charts/BarLineChart', () => ({
  default: ({
    data,
    format,
    tooltipFormat,
    ariaLabel,
  }: {
    data: SeriesPoint[];
    format: (n: number) => string;
    tooltipFormat?: (n: number) => string;
    ariaLabel: string;
  }) => (
    <div data-testid="billing-chart" role="img" aria-label={ariaLabel}>
      {data
        .map(p => `${format(Number(p.billed))}|${tooltipFormat?.(Number(p.collected))}`)
        .join(',')}
    </div>
  ),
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

const party = (over: Partial<Party>) =>
  ({ _id: 'p1', name: 'Mehta Builders', isActive: true, ...over }) as Party;

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();

const bill = (over: Partial<Bill>) =>
  ({
    _id: 'b1',
    billNumber: 'BL-0247',
    partyId: 'p1',
    status: 'sent',
    totalAmount: 184200,
    amountPaid: 0,
    dueDate: daysAgo(19),
    ...over,
  }) as Bill;

const fullSummary: DashboardSummary = {
  billedThisMonth: { value: 420000, previous: 375000 },
  billedLastMonth: { value: 450000, previous: 400000 },
  collectedThisMonth: { value: 300000, previous: 312500 },
  paidOutThisMonth: { value: 0, previous: 0 },
  avgDaysToPay: 18.4,
  aging: {
    buckets: [
      { key: '0-30', amount: 120000 },
      { key: '31-60', amount: 60000 },
      { key: '61-90', amount: 30000 },
      { key: '90+', amount: 90000 },
    ],
    total: 300000,
    advances: 12000,
  },
  stock: [
    {
      itemId: 'i1',
      code: 'PRP3',
      name: 'Props 3m',
      unit: 'pcs',
      atSites: 248,
      inYard: 152,
      damagedLost: 18,
    },
    {
      itemId: 'i2',
      code: 'PLT',
      name: 'Plates',
      unit: 'pcs',
      atSites: 100,
      inYard: 50,
      damagedLost: 0,
    },
  ],
  onRentPct: 63.6,
  activeSites: 7,
  rentPerDay: 12500,
  parties: [{ partyId: 'p1', code: 'MEH', name: 'Mehta Builders', outstanding: 184200 }],
};

const emptySummary: DashboardSummary = {
  billedThisMonth: { value: 0, previous: 0 },
  collectedThisMonth: { value: 0, previous: 0 },
  avgDaysToPay: null,
  aging: {
    buckets: [
      { key: '0-30', amount: 0 },
      { key: '31-60', amount: 0 },
      { key: '61-90', amount: 0 },
      { key: '90+', amount: 0 },
    ],
    total: 0,
    advances: 0,
  },
  stock: [],
  onRentPct: 0,
  activeSites: 0,
  rentPerDay: 0,
  parties: [],
};

const fullSeries: Record<DashboardMetric, Partial<SeriesResponse>> = {
  billing: {
    bucket: 'month',
    points: [
      { t: '2026-10-01', billed: 1840000, collected: 1600000 },
      { t: '2026-11-01', billed: 2000000, collected: 1790000 },
    ],
  },
  utilization: {
    bucket: 'week',
    points: [
      // before any stock: left out of the average
      { t: '2026-11-02', pct: 0, atSites: 0, total: 0 },
      { t: '2026-11-09', pct: 50, atSites: 50, total: 100 },
      { t: '2026-11-16', pct: 130, atSites: 130, total: 100 },
    ],
  },
  steel: {
    bucket: 'month',
    points: [
      { t: '2025-11-01', index: 100, provisional: false },
      { t: '2026-10-01', index: 106, provisional: true },
    ],
    changePct: 6,
  },
};

type SeriesReply = (metric: DashboardMetric, range: string) => Response | undefined;

function useApi({
  businesses = [business],
  parties = [party({}), party({ _id: 'p2', name: 'Old Co', isActive: false })],
  overdue = [bill({})],
  summary = fullSummary,
  series,
  monthToDate = { from: '2026-12-01', to: '2026-12-21', amount: 98765, failedSites: 0 },
}: {
  businesses?: Business[];
  parties?: Party[];
  overdue?: Bill[];
  summary?: DashboardSummary;
  series?: SeriesReply;
  monthToDate?: MonthToDate;
} = {}) {
  const requests: string[] = [];
  server.use(
    http.get(apiUrl('/businesses'), () => ok(businesses)),
    http.get(apiUrl('/businesses/biz-1/parties'), () => ok(parties)),
    http.get(apiUrl('/businesses/biz-1/bills/overdue'), () => ok(overdue)),
    http.get(apiUrl('/businesses/biz-1/dashboard/summary'), () => ok(summary)),
    http.get(apiUrl('/businesses/biz-1/dashboard/month-to-date'), () => ok(monthToDate)),
    http.get(apiUrl('/businesses/biz-1/dashboard/series'), ({ request }) => {
      const q = new URL(request.url).searchParams;
      const metric = q.get('metric') as DashboardMetric;
      const range = q.get('range') ?? '';
      requests.push(`${metric}:${range}`);
      const custom = series?.(metric, range);
      if (custom) return custom;
      return ok({ metric, range, bucket: 'month', points: [], ...fullSeries[metric] });
    })
  );
  return requests;
}

const emptySeries: SeriesReply = (metric, range) =>
  ok({
    metric,
    range,
    bucket: 'month',
    points: metric === 'utilization' ? [{ t: '2026-11-01', pct: 0, atSites: 0, total: 0 }] : [],
    changePct: null,
  });

function Where() {
  const { pathname, state } = useLocation();
  return (
    <>
      <div data-testid="where">{pathname}</div>
      <div data-testid="state">{JSON.stringify(state)}</div>
    </>
  );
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
  it('shows a spinner while loading', () => {
    useApi();
    renderPage();
    expect(screen.getByText('Loading dashboard…')).toBeInTheDocument();
  });

  it('titles the page with the current business name, without a welcome line', async () => {
    useApi();
    renderPage();
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Patel Scaffold Co.' })
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1, name: 'Dashboard' })).not.toBeInTheDocument();
    expect(screen.queryByText(/Welcome to/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Add business/ })).toBeInTheDocument();
  });

  it('falls back to a plain Dashboard heading when the current business is not loaded', async () => {
    useApi({ businesses: [{ _id: 'biz-9', name: 'Other Co' } as Business] });
    renderPage();
    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument();
  });

  it('switches business from the title menu and adds one from it', async () => {
    useApi({ businesses: [business, { _id: 'biz-2', name: 'Sharma Shuttering' } as Business] });
    // After the switch the page loads the other business.
    server.use(
      http.get(apiUrl('/businesses/biz-2/parties'), () => ok([])),
      http.get(apiUrl('/businesses/biz-2/bills/overdue'), () => ok([])),
      http.get(apiUrl('/businesses/biz-2/dashboard/summary'), () => ok(fullSummary))
    );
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

  it('orders the tiles: billed last month, running bill, collected, then the rest, compact', async () => {
    useApi();
    renderPage();
    const first = await screen.findByText('Billed last month');
    const grid = first.closest('.tiles') as HTMLElement;
    const labels = [...grid.children].map(t => t.querySelector('.label')?.textContent);
    expect(labels).toEqual([
      'Billed last month',
      'Running bill this month',
      'Collected this month',
      'Rent per day',
      'Stock on rent',
      'Active sites',
      'Avg days to get paid',
    ]);
    expect([...grid.children].every(t => t.classList.contains('compact'))).toBe(true);
    // desktop: as many as fit at a readable width; phone: two a row
    const css = await readCss('src/pages/dashboard/Dashboard.module.css');
    expect(css).toMatch(
      /\.tiles \{[^}]*grid-template-columns: repeat\(auto-fill, minmax\(180px, 1fr\)\);/
    );
    const phone = css.slice(css.indexOf('@media (max-width: 768px)'));
    expect(phone).toMatch(/\.tiles \{[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/);
  });

  it('shows last month billed against the month before, and the running bill so far', async () => {
    useApi();
    renderPage();
    const tile = async (label: string) =>
      (await screen.findByText(label)).parentElement as HTMLElement;
    const billed = await tile('Billed last month');
    expect(within(billed).getByTitle('₹4,50,000')).toBeInTheDocument();
    const note = within(billed)
      .getByText(/13% vs/)
      .closest('.note');
    expect(note).toHaveTextContent(`▲ up 13% vs ${istMonthLabel(-2)}`);
    expect(note).toHaveClass('tone-positive');
    const running = await tile('Running bill this month');
    expect(await within(running).findByTitle('₹98,765')).toBeInTheDocument();
    expect(within(running).getByText('1–21 Dec')).toBeInTheDocument();
  });

  it('says when some sites could not be counted in the running bill', async () => {
    useApi({ monthToDate: { from: '2026-12-01', to: '2026-12-21', amount: 5000, failedSites: 2 } });
    renderPage();
    expect(await screen.findByText('Some sites not counted')).toBeInTheDocument();
  });

  it('says the running bill could not be worked out when its request fails', async () => {
    useApi();
    server.use(
      http.get(apiUrl('/businesses/biz-1/dashboard/month-to-date'), () =>
        HttpResponse.json({ success: false, message: 'boom' }, { status: 500 })
      )
    );
    renderPage();
    const tile = (await screen.findByText('Running bill this month')).parentElement as HTMLElement;
    expect(await within(tile).findByText('Could not work out')).toBeInTheDocument();
    expect(within(tile).getByText('—')).toBeInTheDocument();
  });

  it('falls back to billed this month from an older backend, without a running bill', async () => {
    useApi({ summary: { billedThisMonth: { value: 500, previous: 400 } } });
    renderPage();
    expect(await screen.findByText('Billed this month')).toBeInTheDocument();
    expect(screen.queryByText('Billed last month')).not.toBeInTheDocument();
    expect(screen.queryByText('Running bill this month')).not.toBeInTheDocument();
  });

  it('shows the KPI tiles with values and month-on-month trends', async () => {
    useApi();
    renderPage();
    const tile = async (label: string) =>
      (await screen.findByText(label)).parentElement as HTMLElement;
    const billed = await tile('Billed last month');
    expect(within(billed).getByText('▲', { exact: false })).toHaveAttribute('aria-hidden', 'true');
    const collected = await tile('Collected this month');
    expect(within(collected).getByTitle('₹3,00,000')).toBeInTheDocument();
    const collectedNote = within(collected)
      .getByText(/4% vs last month/)
      .closest('.note');
    expect(collectedNote).toHaveTextContent('▼ down 4% vs last month');
    expect(collectedNote).toHaveClass('tone-negative');
    expect(within(await tile('Avg days to get paid')).getByText('18')).toBeInTheDocument();
    expect(within(await tile('Stock on rent')).getByText('64%')).toBeInTheDocument();
    expect(within(await tile('Active sites')).getByText('7')).toBeInTheDocument();
    expect(within(await tile('Rent per day')).getByTitle('₹12,500')).toBeInTheDocument();
  });

  it('shows the three charts with range presets and range headlines', async () => {
    const requests = useApi();
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Billed vs collected' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Stock on rent %' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Steel price index' })).toBeInTheDocument();
    expect(screen.getByText('Govt WPI · mild steel bars & rods · monthly')).toBeInTheDocument();
    expect(await screen.findByText('₹38.4L billed · ₹33.9L collected (88%)')).toBeInTheDocument();
    expect(await screen.findByText('avg 75% on rent')).toBeInTheDocument();
    expect(await screen.findByText(/6\.0% over 1Y/)).toHaveTextContent('▲ up 6.0% over 1Y');
    // each chart is one image named by its title and headline (plain text, "up" not ▲)
    expect(
      await screen.findByRole('img', {
        name: 'Billed vs collected: ₹38.4L billed · ₹33.9L collected (88%)',
      })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: 'Stock on rent %: avg 75% on rent' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: 'Steel price index: up 6.0% over 1Y' })
    ).toBeInTheDocument();
    const groups = screen.getAllByRole('radiogroup', { name: 'Chart range' });
    expect(groups).toHaveLength(3);
    expect(within(groups[0]).getByRole('radio', { name: '1Y' })).toHaveAttribute(
      'aria-checked',
      'true'
    );
    expect(within(groups[1]).getByRole('radio', { name: '6M' })).toHaveAttribute(
      'aria-checked',
      'true'
    );
    expect(within(groups[1]).getAllByRole('radio')).toHaveLength(6);
    expect(
      within(groups[2])
        .getAllByRole('radio')
        .map(r => r.textContent)
    ).toEqual(['1Y', '3Y', 'All']);
    // axes compact, tooltips full; utilization clamped to 0–100
    expect(await screen.findByTestId('billing-chart')).toHaveTextContent(
      '₹18.4L|₹16,00,000,₹20L|₹17,90,000'
    );
    expect(await screen.findByTestId('line-pct')).toHaveTextContent('0%,50%,100%');
    expect(await screen.findByTestId('line-index')).toHaveTextContent('100,106');
    expect(requests).toEqual(expect.arrayContaining(['billing:1Y', 'utilization:6M', 'steel:1Y']));
  });

  it('requests the new range when a preset is picked', async () => {
    const requests = useApi();
    const { user } = renderPage();
    const groups = await screen.findAllByRole('radiogroup', { name: 'Chart range' });
    await user.click(within(groups[0]).getByRole('radio', { name: '3M' }));
    await waitFor(() => expect(requests).toContain('billing:3M'));
    await user.click(within(groups[2]).getByRole('radio', { name: 'All' }));
    expect(await screen.findByText(/6\.0% over all time/)).toHaveTextContent(
      '▲ up 6.0% over all time'
    );
  });

  it('shows a falling steel index and no headline without a change', async () => {
    let change: number | null = -2.14;
    useApi({
      series: (metric, range) =>
        metric === 'steel'
          ? ok({ ...fullSeries.steel, metric, range, changePct: change })
          : undefined,
    });
    const { user } = renderPage();
    const groups = await screen.findAllByRole('radiogroup', { name: 'Chart range' });
    await user.click(within(groups[2]).getByRole('radio', { name: '3Y' }));
    expect(await screen.findByText(/2\.1% over 3Y/)).toHaveTextContent('▼ down 2.1% over 3Y');
    expect(
      screen.getByRole('img', { name: 'Steel price index: down 2.1% over 3Y' })
    ).toBeInTheDocument();
    change = null;
    await user.click(within(groups[2]).getByRole('radio', { name: 'All' }));
    await waitFor(() => expect(screen.queryByText(/over/)).not.toBeInTheDocument());
  });

  it('shows a flat steel index as a neutral change with no arrow', async () => {
    useApi({
      series: (metric, range) =>
        metric === 'steel' ? ok({ ...fullSeries.steel, metric, range, changePct: 0 }) : undefined,
    });
    renderPage();
    const headline = await screen.findByText(/0\.0% over 1Y/);
    expect(headline).toHaveTextContent(/^0\.0% over 1Y$/);
    expect(
      screen.getByRole('img', { name: 'Steel price index: 0.0% over 1Y' })
    ).toBeInTheDocument();
  });

  it('shows outstanding by age with the advances footnote', async () => {
    useApi();
    renderPage();
    const card = (await screen.findByRole('heading', { name: 'Outstanding by age' })).closest(
      'section'
    ) as HTMLElement;
    expect(within(card).getByText('90+ days')).toBeInTheDocument();
    expect(within(card).getByText('₹90,000')).toBeInTheDocument();
    // the total is the card's headline, in full
    expect(within(card).getByText('₹3,00,000')).toHaveClass('mono');
    expect(card).toHaveTextContent('₹3,00,000 outstanding');
    expect(within(card).getByText('₹12,000 in advances not shown')).toBeInTheDocument();
  });

  it('names what is owed to suppliers apart from the total', async () => {
    useApi({ summary: { ...fullSummary, aging: { ...fullSummary.aging!, supplierDues: 60000 } } });
    renderPage();
    expect(
      await screen.findByText('₹12,000 in advances not shown · ₹60,000 owed to suppliers')
    ).toBeInTheDocument();
  });

  it('charts stock and outstanding by party, a bar opening the party', async () => {
    useApi();
    renderPage();
    await screen.findByRole('img', { name: 'Stock: 2 items, 348 pieces at sites' });
    const stock = screen.getByRole('region', { name: 'Stock, scrollable' });
    expect(within(stock).getByText('PRP3')).toBeInTheDocument();
    expect(within(stock).getByText('PLT')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /All stock/ })).toHaveAttribute('href', '/inventory');

    await screen.findByRole('img', { name: 'Outstanding by party: 1 party, ₹1.8L' });
    const parties = screen.getByRole('region', { name: 'Outstanding by party, scrollable' });
    expect(within(parties).getByText('MEH')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /All parties/ })).toHaveAttribute('href', '/parties');
    fireEvent.click(parties.querySelector('.recharts-wrapper') as Element, {
      clientX: 28,
      clientY: 100,
    });
    expect(await screen.findByTestId('where')).toHaveTextContent('/parties/p1');
  });

  it('hides money tiles, the billing chart and aging for a role without bills/payments', async () => {
    const requests = useApi({
      summary: {
        stock: fullSummary.stock,
        onRentPct: 40,
        activeSites: 3,
        rentPerDay: 900,
      },
    });
    renderPage();
    expect(await screen.findByText('Active sites')).toBeInTheDocument();
    expect(screen.queryByText('Billed this month')).not.toBeInTheDocument();
    expect(screen.queryByText('Billed last month')).not.toBeInTheDocument();
    expect(screen.queryByText('Running bill this month')).not.toBeInTheDocument();
    expect(screen.queryByText('Collected this month')).not.toBeInTheDocument();
    expect(screen.queryByText('Avg days to get paid')).not.toBeInTheDocument();
    expect(screen.queryByText('Outstanding by age')).not.toBeInTheDocument();
    expect(screen.queryByText('Billed vs collected')).not.toBeInTheDocument();
    expect(await screen.findByText('avg 75% on rent')).toBeInTheDocument();
    // outstanding needs bills and payments: the backend leaves the key out
    expect(screen.queryByText('Outstanding by party')).not.toBeInTheDocument();
    expect(requests.some(r => r.startsWith('billing'))).toBe(false);
  });

  it('hides stock sections and skips utilization without inventory access', async () => {
    const requests = useApi({
      summary: {
        billedThisMonth: fullSummary.billedThisMonth,
        collectedThisMonth: fullSummary.collectedThisMonth,
        avgDaysToPay: 10,
        aging: fullSummary.aging,
      },
    });
    renderPage();
    expect(await screen.findByText('Billed this month')).toBeInTheDocument();
    expect(screen.queryByText(/Stock on rent/)).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Stock' })).not.toBeInTheDocument();
    expect(screen.queryByText('Outstanding by party')).not.toBeInTheDocument();
    expect(await screen.findByText(/6\.0% over 1Y/)).toBeInTheDocument();
    expect(requests.some(r => r.startsWith('utilization'))).toBe(false);
  });

  it('shows zeros and empty states for a brand-new business', async () => {
    useApi({ summary: emptySummary, overdue: [], series: emptySeries });
    renderPage();
    const billed = (await screen.findByText('Billed this month')).parentElement as HTMLElement;
    expect(within(billed).getByTitle('₹0')).toBeInTheDocument();
    expect(within(billed).queryByText(/vs last month/)).not.toBeInTheDocument();
    expect(screen.getByText('Not enough data')).toBeInTheDocument();
    expect(screen.getByText('0%')).toBeInTheDocument();
    expect(await screen.findAllByText('No data yet')).toHaveLength(2);
    expect(await screen.findByText('Steel index not available')).toBeInTheDocument();
    expect(screen.getByText('Nothing outstanding')).toBeInTheDocument();
    // a list, not a chart: the empty card collapses to its content height
    expect(screen.getByText('Nothing outstanding').closest('.body')).toHaveClass('fit');
    const aging = screen
      .getByRole('heading', { name: 'Outstanding by age' })
      .closest('section') as HTMLElement;
    expect(aging).toHaveTextContent('₹0 outstanding');
    expect(screen.getByText('No stock yet')).toBeInTheDocument();
    expect(screen.getByText('Nobody owes you money')).toBeInTheDocument();
    expect(screen.queryByText(/NaN/)).not.toBeInTheDocument();
  });

  it('keeps the page when the steel or billing series fails', async () => {
    useApi({
      series: metric =>
        metric === 'steel'
          ? HttpResponse.json({ success: false, message: 'boom' }, { status: 500 })
          : metric === 'billing'
            ? HttpResponse.json({ success: false, message: 'Forbidden' }, { status: 403 })
            : undefined,
    });
    renderPage();
    expect(await screen.findByText('Steel index not available')).toBeInTheDocument();
    expect(await screen.findByText('Not available')).toBeInTheDocument();
    expect(await screen.findByText('avg 75% on rent')).toBeInTheDocument();
    expect(screen.getByText('Billed last month')).toBeInTheDocument();
    expect(await screen.findByRole('table')).toBeInTheDocument();
  });

  it('clamps the stock on rent tile to 100% like the chart', async () => {
    useApi({ summary: { ...fullSummary, onRentPct: 130 } });
    renderPage();
    const tile = (await screen.findByText('Stock on rent')).parentElement as HTMLElement;
    expect(within(tile).getByText('100%')).toBeInTheDocument();
  });

  it('shows expenses after collected only when this or last month had any; a rise reads negative', async () => {
    useApi({ summary: { ...fullSummary, expensesThisMonth: { value: 6000, previous: 4000 } } });
    renderPage();
    const first = await screen.findByText('Billed last month');
    const labels = [...(first.closest('.tiles') as HTMLElement).children].map(
      t => t.querySelector('.label')?.textContent
    );
    expect(labels.slice(0, 4)).toEqual([
      'Billed last month',
      'Running bill this month',
      'Collected this month',
      'Expenses this month',
    ]);
    const expenses = (await screen.findByText('Expenses this month')).parentElement as HTMLElement;
    expect(within(expenses).getByTitle('₹6,000')).toBeInTheDocument();
    const note = within(expenses)
      .getByText(/50% vs last month/)
      .closest('.note');
    expect(note).toHaveTextContent('▲ up 50% vs last month');
    expect(note).toHaveClass('tone-negative');
  });

  it('shows the expenses card above outstanding by age when the summary has expenses', async () => {
    useApi({
      summary: {
        ...fullSummary,
        expenses: {
          purchases: 1000,
          payouts: 0,
          total: 1000,
          lastMonthTotal: 0,
          recent: [],
        },
      },
    });
    renderPage();
    const expenses = await screen.findByRole('heading', { name: 'Expenses' });
    const aging = screen.getByRole('heading', { name: 'Outstanding by age' });
    expect(expenses.compareDocumentPosition(aging) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('has no expenses card without expenses', async () => {
    useApi();
    renderPage();
    await screen.findByRole('heading', { name: 'Outstanding by age' });
    expect(screen.queryByRole('heading', { name: 'Expenses' })).not.toBeInTheDocument();
  });

  it('shows deposits held only when some are held', async () => {
    useApi({ summary: { ...fullSummary, depositsHeld: { amount: 45000, parties: 3 } } });
    renderPage();
    const tile = (await screen.findByText('Deposits held')).parentElement as HTMLElement;
    expect(within(tile).getByTitle('₹45,000')).toBeInTheDocument();
    expect(within(tile).getByText('3 parties')).toBeInTheDocument();
  });

  it('hides deposits held at zero', async () => {
    useApi({ summary: { ...fullSummary, depositsHeld: { amount: 0, parties: 0 } } });
    renderPage();
    await screen.findByText('Billed last month');
    expect(screen.queryByText('Deposits held')).not.toBeInTheDocument();
  });

  it('an older backend sends payouts only; a drop reads positive', async () => {
    useApi({ summary: { ...fullSummary, paidOutThisMonth: { value: 0, previous: 4000 } } });
    renderPage();
    const expenses = (await screen.findByText('Expenses this month')).parentElement as HTMLElement;
    expect(
      within(expenses)
        .getByText(/100% vs last month/)
        .closest('.note')
    ).toHaveClass('tone-positive');
  });

  it('shows a flat month as 0% without a direction', async () => {
    useApi({
      summary: { billedThisMonth: { value: 500, previous: 500 } },
    });
    renderPage();
    expect(await screen.findByText('0% vs last month')).toBeInTheDocument();
  });

  it('shows an error with retry when the summary fails, keeping the overdue table', async () => {
    useApi();
    server.use(
      http.get(apiUrl('/businesses/biz-1/dashboard/summary'), () =>
        HttpResponse.json({ success: false, message: 'Summary down' }, { status: 500 })
      )
    );
    renderPage();
    expect(await screen.findByText('Summary down')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Try again/ })).toBeInTheDocument();
    expect(await screen.findByRole('table')).toBeInTheDocument();
  });

  it('lists overdue bills with party, days and links to the bill', async () => {
    useApi();
    renderPage();
    const table = await screen.findByRole('table');
    expect(within(table).getByRole('link', { name: 'BL-0247' })).toHaveAttribute(
      'href',
      '/bills/b1'
    );
    expect(within(table).getByText('Mehta Builders')).toBeInTheDocument();
    expect(within(table).getByText('₹1,84,200')).toBeInTheDocument();
    expect(within(table).getByText('19 days')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /All bills/ })).toHaveAttribute('href', '/bills');
  });

  it('opens an overdue bill on row click with the overdue list as context', async () => {
    useApi();
    const { user } = renderPage();
    const table = await screen.findByRole('table');
    await user.click(within(table).getByText('Mehta Builders'));
    expect(screen.getByTestId('where')).toHaveTextContent('/bills/b1');
    expect(JSON.parse(screen.getByTestId('state').textContent ?? '').recordNav).toEqual({
      paths: ['/bills/b1'],
      index: 0,
    });
  });

  it('counts an overdue bill under 24h as 1 day', async () => {
    useApi({ overdue: [bill({ dueDate: daysAgo(0.25) })] });
    renderPage();
    const table = await screen.findByRole('table');
    expect(within(table).getByText('1 day')).toBeInTheDocument();
  });

  it('shows at most 5 overdue rows and hides the party column when no party is found', async () => {
    const many = Array.from({ length: 7 }, (_, i) =>
      bill({ _id: `o${i}`, billNumber: `OV-${i}`, partyId: 'ghost' })
    );
    useApi({ overdue: many });
    renderPage();
    const table = await screen.findByRole('table');
    expect(within(table).getAllByRole('row')).toHaveLength(6); // header + 5
    expect(within(table).queryByRole('columnheader', { name: 'Party' })).not.toBeInTheDocument();
  });

  it('omits the overdue card when nothing is overdue', async () => {
    useApi({ overdue: [] });
    renderPage();
    await screen.findByText('Active sites');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByText('Overdue bills')).not.toBeInTheDocument();
  });

  it('opens the business modal from Add business and alerts on success', async () => {
    useApi();
    server.use(http.post(apiUrl('/businesses'), () => ok(business)));
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});
    const { user } = renderPage();
    await user.click(await screen.findByRole('button', { name: /Add business/ }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(/Business name/), 'New Co');
    await user.click(within(dialog).getByRole('button', { name: /create|save/i }));
    await waitFor(() =>
      expect(alertSpy).toHaveBeenCalledWith(
        expect.stringContaining('Business created successfully')
      )
    );
  });

  it('alerts with the error message when creation fails', async () => {
    useApi();
    server.use(
      http.post(apiUrl('/businesses'), () =>
        HttpResponse.json({ success: false, message: 'Nope' }, { status: 400 })
      )
    );
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});
    const { user } = renderPage();
    await user.click(await screen.findByRole('button', { name: /Add business/ }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(/Business name/), 'New Co');
    await user.click(within(dialog).getByRole('button', { name: /create|save/i }));
    await waitFor(() => expect(alertSpy).toHaveBeenCalled());
    expect(alertSpy).not.toHaveBeenCalledWith(expect.stringContaining('successfully'));
  });

  it('with no businesses, shows an empty state that opens the create modal', async () => {
    useApi({ businesses: [] });
    const { user } = renderPage(signedIn(''));
    expect(await screen.findByText('No businesses yet')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Create business/ }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });
});

describe('DashboardPage shortcut row', () => {
  const setPhone = (phone: boolean) =>
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({
        matches: phone && query === '(max-width: 768px)',
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }))
    );
  afterEach(() => vi.unstubAllGlobals());

  it('shows a swipeable row of section shortcuts on phones', async () => {
    setPhone(true);
    useApi();
    const { user } = renderPage();
    const row = await screen.findByRole('list', { name: 'Shortcuts' });
    const names = within(row)
      .getAllByRole('button')
      .map(b => b.textContent);
    expect(names).toEqual([
      'Inventory',
      'Parties',
      'Agreements',
      'Challans',
      'Bills',
      'Notes',
      'Payments',
      'Purchases',
      'Reports',
      'Team',
      'Year close',
    ]);
    await user.click(within(row).getByRole('button', { name: 'Bills' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/bills');
  });

  it('shows the open business as a big card above the shortcuts in the phone shell', async () => {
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
    const row = await screen.findByRole('list', { name: 'Shortcuts' });
    const card = screen.getByRole('button', { name: /Patel Scaffold Co\./ });
    expect(card).toHaveTextContent('Business');
    expect(card.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('has no shortcut row on desktop', async () => {
    setPhone(false);
    useApi();
    renderPage();
    await screen.findByRole('heading', { name: 'Patel Scaffold Co.' });
    expect(screen.queryByRole('list', { name: 'Shortcuts' })).not.toBeInTheDocument();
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
