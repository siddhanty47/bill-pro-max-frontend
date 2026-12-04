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

function setup() {
  server.use(
    http.get(apiUrl('/businesses'), () => ok([])),
    http.get(apiUrl('/businesses/biz-1/reports/catalog'), () => ok(catalog)),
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
    { route: '/reports', preloadedState: signedIn() }
  );
}

describe('ReportsPage', () => {
  it('lists the catalog by category', async () => {
    setup();
    expect(await screen.findByRole('heading', { name: 'Reports' })).toBeInTheDocument();
    const parties = await screen.findByRole('table', { name: 'Parties reports' });
    expect(within(parties).getByRole('link', { name: 'Party ledger' })).toHaveAttribute(
      'href',
      '/reports/party-ledger'
    );
    expect(within(parties).getByText('Unpaid amounts by age.')).toBeInTheDocument();
  });

  it('filters the catalog by search', async () => {
    const { user } = setup();
    const parties = await screen.findByRole('table', { name: 'Parties reports' });
    await user.type(screen.getByRole('searchbox', { name: 'Search reports' }), 'aging');
    expect(within(parties).queryByRole('link', { name: 'Party ledger' })).not.toBeInTheDocument();
    expect(within(parties).getByRole('link', { name: 'Party aging' })).toBeInTheDocument();
  });

  it('shows an empty state when the search matches nothing', async () => {
    const { user } = setup();
    await screen.findByRole('table', { name: 'Parties reports' });
    await user.type(screen.getByRole('searchbox', { name: 'Search reports' }), 'zzz');
    expect(screen.getByText('No reports match')).toBeInTheDocument();
  });

  it('Generate again opens the report with its saved filters', async () => {
    const { user } = setup();
    const history = await screen.findByRole('table', { name: 'Recent reports' });
    await user.click(within(history).getByRole('button', { name: 'Generate again' }));
    expect(screen.getByTestId('where')).toHaveTextContent(
      '/reports/party-aging?partyId=p1&from=2026-04-01&to=2026-04-30&run=1'
    );
  });
});
