import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { Route, Routes, useLocation } from 'react-router-dom';
import { ReportPage } from './ReportPage';
import { renderWithProviders, signedIn } from '../test/render';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';

vi.mock('../utils/download', () => ({ saveBlob: vi.fn() }));

const ledger = {
  type: 'ledger',
  business: { name: 'Biz' },
  party: { name: 'Mehta Builders', code: 'MEHT' },
  period: { from: '2026-04-01T00:00:00.000Z', to: '2026-04-30T00:00:00.000Z' },
  openingBalance: 0,
  entries: [
    {
      date: '2026-04-02T00:00:00.000Z',
      description: 'Bill B-0001',
      reference: 'B-0001',
      debit: 1200,
      credit: 0,
      balance: 1200,
    },
  ],
  totalDebits: 1200,
  totalCredits: 0,
  closingBalance: 1200,
  currency: 'INR',
};

function Where() {
  const location = useLocation();
  return <p data-testid="where">{location.pathname + location.search}</p>;
}

function setup(route: string) {
  const calls = { data: 0 };
  server.use(
    http.get(apiUrl('/businesses'), () => ok([])),
    http.get(apiUrl('/businesses/biz-1/parties'), () =>
      ok([{ _id: 'p1', name: 'Mehta Builders', code: 'MEHT', sites: [], agreements: [] }])
    ),
    http.get(apiUrl('/businesses/biz-1/parties/p1'), () =>
      ok({ _id: 'p1', name: 'Mehta Builders', code: 'MEHT', sites: [], agreements: [] })
    ),
    http.get(apiUrl('/businesses/biz-1/reports/party-ledger/data'), () => {
      calls.data += 1;
      return ok(ledger);
    }),
    http.get(apiUrl('/businesses/biz-1/reports/runs'), () =>
      HttpResponse.json({
        success: true,
        data: [],
        pagination: {
          page: 1,
          pageSize: 20,
          total: 0,
          totalPages: 1,
          hasNext: false,
          hasPrev: false,
        },
        message: 'ok',
        timestamp: '',
      })
    )
  );
  const utils = renderWithProviders(
    <>
      <Routes>
        <Route path="/reports/:type" element={<ReportPage />} />
      </Routes>
      <Where />
    </>,
    { route, preloadedState: signedIn() }
  );
  return { ...utils, calls };
}

describe('ReportPage', () => {
  it('unknown type shows empty state', async () => {
    setup('/reports/nope');
    expect(await screen.findByText('Report not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to All reports' })).toHaveAttribute(
      'href',
      '/reports'
    );
  });

  it('runs a deep link with run=1 straight away', async () => {
    const { calls } = setup('/reports/party-ledger?partyId=p1&from=2026-04-01&to=2026-04-30&run=1');
    expect(await screen.findByRole('heading', { name: 'Party ledger' })).toBeInTheDocument();
    expect(await screen.findByText('Bill B-0001')).toBeInTheDocument();
    expect(calls.data).toBe(1);
  });

  it('does not run a deep link without run=1', async () => {
    const { calls } = setup('/reports/party-ledger?partyId=p1&from=2026-04-01&to=2026-04-30');
    await screen.findByRole('heading', { name: 'Party ledger' });
    await new Promise(r => setTimeout(r, 50));
    expect(calls.data).toBe(0);
  });

  it('keeps the filters in the URL', async () => {
    setup('/reports/party-ledger?partyId=p1');
    await screen.findByRole('heading', { name: 'Party ledger' });
    fireEvent.change(screen.getByLabelText(/^From/), { target: { value: '2026-04-01' } });
    expect(screen.getByTestId('where')).toHaveTextContent(
      '/reports/party-ledger?partyId=p1&from=2026-04-01'
    );
  });
});
