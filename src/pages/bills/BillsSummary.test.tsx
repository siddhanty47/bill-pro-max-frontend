import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import { BillsSummary } from './BillsSummary';
import { renderWithProviders, signedIn } from '../../test/render';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';
import { istMonthLabel } from '../dashboard/dashboardFormat';

describe('BillsSummary', () => {
  it('shows outstanding, overdue, billed and collected', async () => {
    server.use(
      http.get(apiUrl('/businesses/biz-1/dashboard/summary'), () =>
        ok({
          aging: { buckets: [], total: 125000, advances: 0 },
          billedThisMonth: { value: 50000, previous: 0 },
          collectedThisMonth: { value: 20000, previous: 0 },
        })
      ),
      http.get(apiUrl('/businesses/biz-1/dashboard/nav-counts'), () => ok({ overdueBills: 3 }))
    );
    renderWithProviders(<BillsSummary businessId="biz-1" />, { preloadedState: signedIn() });
    const strip = await screen.findByLabelText('Bills summary');
    // Money shortens instead of wrapping in a narrow cell; the full amount stays in the title
    expect(within(strip).getByTitle('₹1,25,000')).toBeInTheDocument();
    expect(await within(strip).findByText('3')).toBeVisible();
    expect(within(strip).getByTitle('₹50,000')).toBeVisible();
    expect(within(strip).getByTitle('₹20,000')).toBeVisible();
  });

  it('shows last month billed against the month before and the running bill, like the dashboard', async () => {
    server.use(
      http.get(apiUrl('/businesses/biz-1/dashboard/summary'), () =>
        ok({
          aging: { buckets: [], total: 125000, advances: 0 },
          billedThisMonth: { value: 7, previous: 0 },
          billedLastMonth: { value: 450000, previous: 400000 },
          collectedThisMonth: { value: 20000, previous: 0 },
        })
      ),
      http.get(apiUrl('/businesses/biz-1/dashboard/nav-counts'), () => ok({ overdueBills: 3 })),
      http.get(apiUrl('/businesses/biz-1/dashboard/month-to-date'), () =>
        ok({ from: '2026-12-01', to: '2026-12-21', amount: 98765, failedSites: 0 })
      )
    );
    renderWithProviders(<BillsSummary businessId="biz-1" />, { preloadedState: signedIn() });
    const strip = await screen.findByLabelText('Bills summary');
    await within(strip).findByTitle('₹98,765');
    const labels = within(strip)
      .getAllByRole('term')
      .map(t => t.textContent);
    expect(labels).toEqual([
      'Outstanding',
      'Overdue bills',
      'Billed last month',
      'Running bill this month',
      'Collected this month',
    ]);
    const billed = within(strip).getByText('Billed last month').nextElementSibling as HTMLElement;
    expect(billed).toHaveTextContent('₹4,50,000');
    expect(billed).toHaveTextContent(`▲ up 13% vs ${istMonthLabel(-2)}`);
    const running = within(strip).getByText('Running bill this month')
      .nextElementSibling as HTMLElement;
    expect(within(running).getByTitle('₹98,765')).toBeInTheDocument();
    expect(running).toHaveTextContent('1–21 Dec');
  });

  it('says when some sites are not in the running bill', async () => {
    server.use(
      http.get(apiUrl('/businesses/biz-1/dashboard/summary'), () =>
        ok({ billedLastMonth: { value: 1, previous: 0 } })
      ),
      http.get(apiUrl('/businesses/biz-1/dashboard/month-to-date'), () =>
        ok({ from: '2026-12-01', to: '2026-12-21', amount: 5, failedSites: 1 })
      )
    );
    renderWithProviders(<BillsSummary businessId="biz-1" />, { preloadedState: signedIn() });
    expect(await screen.findByText('Some sites not counted')).toBeInTheDocument();
  });

  it('says the running bill could not be worked out when its request fails', async () => {
    server.use(
      http.get(apiUrl('/businesses/biz-1/dashboard/summary'), () =>
        ok({ billedLastMonth: { value: 1, previous: 0 } })
      ),
      http.get(apiUrl('/businesses/biz-1/dashboard/month-to-date'), () =>
        HttpResponse.json({ success: false, message: 'boom' }, { status: 500 })
      )
    );
    renderWithProviders(<BillsSummary businessId="biz-1" />, { preloadedState: signedIn() });
    expect(await screen.findByText('Could not work out')).toBeInTheDocument();
  });

  it('shows nothing-owed amounts without a warning tone and hides unreadable facts', async () => {
    server.use(
      http.get(apiUrl('/businesses/biz-1/dashboard/summary'), () =>
        ok({ aging: { buckets: [], total: 0, advances: 0 } })
      ),
      http.get(apiUrl('/businesses/biz-1/dashboard/nav-counts'), () => ok({ overdueBills: 0 }))
    );
    renderWithProviders(<BillsSummary businessId="biz-1" />, { preloadedState: signedIn() });
    const strip = await screen.findByLabelText('Bills summary');
    expect(await within(strip).findByText('0')).toBeVisible();
    expect(within(strip).queryByText('Billed this month')).not.toBeInTheDocument();
  });

  it('renders nothing when the role reads none of it', async () => {
    renderWithProviders(<BillsSummary businessId="biz-1" />, { preloadedState: signedIn() });
    await new Promise(r => setTimeout(r, 30));
    expect(screen.queryByLabelText('Bills summary')).not.toBeInTheDocument();
  });
});

it('keeps its place with bones while the figures load', async () => {
  server.use(http.get(apiUrl('/businesses/biz-1/dashboard/summary'), () => delay('infinite')));
  renderWithProviders(<BillsSummary businessId="biz-1" />);
  expect(await screen.findByRole('status', { name: 'Loading bills summary' })).toBeInTheDocument();
});
