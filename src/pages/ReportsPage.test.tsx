import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { Route, Routes, useLocation } from 'react-router-dom';
import { ReportsPage } from './ReportsPage';
import { renderWithProviders, signedIn } from '../test/render';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';
import type { ReportRun } from '../types';

const catalog = [
  {
    type: 'party-ledger',
    title: 'Party ledger',
    description: 'Bills, notes and payments.',
    category: 'parties',
  },
  {
    type: 'party-aging',
    title: 'Party aging',
    description: 'Unpaid amounts by age.',
    category: 'parties',
  },
  {
    type: 'stock-summary',
    title: 'Stock summary',
    description: 'Owned, on rent and in yard.',
    category: 'inventory',
  },
];

const run: ReportRun = {
  _id: 'r1',
  type: 'party-aging',
  params: { partyId: 'p1', from: '2026-04-01', to: '2026-04-30' },
  title: 'Mehta Builders · 01 Apr 2026 – 30 Apr 2026',
  lastRunAt: '2026-12-04T10:00:00.000Z',
  lastRunBy: { userId: 'u1', name: 'Asha' },
  lastFormat: 'view',
  runCount: 1,
};

function Where() {
  const location = useLocation();
  return <p data-testid="where">{location.pathname + location.search}</p>;
}

function setup(route = '/reports', reports = catalog) {
  server.use(
    http.get(apiUrl('/businesses'), () => ok([])),
    http.get(apiUrl('/businesses/biz-1/reports/catalog'), () => ok(reports)),
    http.get(apiUrl('/businesses/biz-1/reports/runs'), () =>
      HttpResponse.json({
        success: true,
        data: [run],
        pagination: {
          page: 1,
          pageSize: 20,
          total: 1,
          totalPages: 1,
          hasNext: false,
          hasPrev: false,
        },
        message: 'ok',
        timestamp: '',
      })
    )
  );
  return renderWithProviders(
    <Routes>
      <Route path="/reports" element={<ReportsPage />} />
      <Route path="/reports/:type" element={<Where />} />
    </Routes>,
    { route, preloadedState: signedIn() }
  );
}

describe('ReportsPage', () => {
  it('opens on the first category', async () => {
    setup();
    expect(await screen.findByRole('heading', { name: 'Reports' })).toBeInTheDocument();
    const parties = await screen.findByRole('table', { name: 'Parties reports' });
    expect(within(parties).getByRole('link', { name: 'Party ledger' })).toHaveAttribute(
      'href',
      '/reports/party-ledger'
    );
    expect(within(parties).getByText('Unpaid amounts by age.')).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: 'Inventory reports' })).not.toBeInTheDocument();
    expect(screen.queryByRole('table', { name: 'Recent reports' })).not.toBeInTheDocument();
  });

  it('has a tab for each category with reports, then Recent', async () => {
    const { user } = setup();
    await screen.findAllByRole('link', { name: 'Party ledger' });
    expect(screen.getAllByRole('tab').map(t => t.textContent)).toEqual([
      'Parties',
      'Inventory',
      'Recent',
    ]);
    await user.click(screen.getByRole('tab', { name: 'Inventory' }));
    expect(await screen.findByRole('table', { name: 'Inventory reports' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Inventory' })).toHaveAttribute('aria-selected', 'true');
  });

  it('opens the tab in the address, or the first when the caller has no such tab', async () => {
    const { unmount } = setup('/reports?tab=inventory');
    expect((await screen.findAllByRole('link', { name: 'Stock summary' }))[0]).toBeInTheDocument();
    unmount();
    setup('/reports?tab=challans');
    expect((await screen.findAllByRole('link', { name: 'Party ledger' }))[0]).toBeInTheDocument();
  });

  it('opens a report from anywhere on its row', async () => {
    const { user } = setup();
    const parties = await screen.findByRole('table', { name: 'Parties reports' });
    await user.click(await within(parties).findByText('Unpaid amounts by age.'));
    expect(screen.getByTestId('where')).toHaveTextContent('/reports/party-aging');
  });

  it('says so when the caller can read no reports', async () => {
    setup('/reports', []);
    expect(await screen.findByText('No reports available')).toBeInTheDocument();
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
  });

  it('shows a load error with a retry', async () => {
    setup();
    server.use(
      http.get(apiUrl('/businesses/biz-1/reports/catalog'), () =>
        HttpResponse.json({ success: false, message: 'Server down' }, { status: 500 })
      )
    );
    expect(await screen.findByRole('button', { name: /try again|retry/i })).toBeInTheDocument();
  });

  it('searches every category, and a tab change clears the search', async () => {
    const { user } = setup();
    await screen.findAllByRole('link', { name: 'Party ledger' });
    await user.type(screen.getByRole('searchbox', { name: 'Search reports' }), 'stock');
    expect(await screen.findByRole('table', { name: 'Inventory reports' })).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: 'Parties reports' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Inventory' }));
    expect(screen.getByRole('searchbox', { name: 'Search reports' })).toHaveValue('');
  });

  it('filters the catalog by search', async () => {
    const { user } = setup();
    await screen.findAllByRole('link', { name: 'Party ledger' });
    const parties = screen.getByRole('table', { name: 'Parties reports' });
    await user.type(screen.getByRole('searchbox', { name: 'Search reports' }), 'aging');
    expect(within(parties).queryByRole('link', { name: 'Party ledger' })).not.toBeInTheDocument();
    expect(within(parties).getByRole('link', { name: 'Party aging' })).toBeInTheDocument();
  });

  it('shows an empty state when the search matches nothing', async () => {
    const { user } = setup();
    await screen.findAllByRole('link', { name: 'Party ledger' });
    await user.type(screen.getByRole('searchbox', { name: 'Search reports' }), 'zzz');
    expect(screen.getByText('No reports match')).toBeInTheDocument();
  });

  it('Generate again opens the report with its saved filters', async () => {
    const { user } = setup();
    await user.click(await screen.findByRole('tab', { name: 'Recent' }));
    const history = await screen.findByRole('table', { name: 'Recent reports' });
    await user.click(within(history).getByRole('button', { name: 'Generate again' }));
    expect(screen.getByTestId('where')).toHaveTextContent(
      '/reports/party-aging?partyId=p1&from=2026-04-01&to=2026-04-30&run=1'
    );
  });
});
