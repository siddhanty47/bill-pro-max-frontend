import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { ReportRunner } from './ReportRunner';
import { renderWithProviders, signedIn } from '../../test/render';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';
import type { ReportParams } from '../../types';

vi.mock('../../utils/download', () => ({ saveBlob: vi.fn() }));

const BASE = '/businesses/biz-1/reports/party-ledger';
const complete: ReportParams = { partyId: 'p1', from: '2026-04-01', to: '2026-04-30' };

const ledger = {
  type: 'ledger',
  business: { name: 'Biz' },
  party: { name: 'Mehta Builders', code: 'MEHT' },
  period: { from: '2026-04-01T00:00:00.000Z', to: '2026-04-30T00:00:00.000Z' },
  openingBalance: 5000,
  entries: [
    {
      date: '2026-04-02T00:00:00.000Z',
      description: 'Bill B-0001',
      reference: 'B-0001',
      debit: 1200,
      credit: 0,
      balance: 6200,
    },
  ],
  totalDebits: 1200,
  totalCredits: 0,
  closingBalance: 6200,
  currency: 'INR',
};

function setup() {
  const calls = { data: 0, pdf: '' };
  server.use(
    http.get(apiUrl('/businesses'), () => ok([])),
    http.get(apiUrl('/businesses/biz-1/parties'), () => ok([])),
    http.get(apiUrl('/businesses/biz-1/parties/p1'), () =>
      ok({ _id: 'p1', name: 'Mehta Builders', code: 'MEHT', sites: [], agreements: [] })
    ),
    http.get(apiUrl(`${BASE}/data`), () => {
      calls.data += 1;
      return ok(ledger);
    }),
    http.get(apiUrl(`${BASE}/pdf`), ({ request }) => {
      calls.pdf = new URL(request.url).search;
      return new Response('%PDF', { headers: { 'Content-Type': 'application/pdf' } });
    })
  );
  return calls;
}

describe('ReportRunner', () => {
  it('does not run until params complete', async () => {
    const calls = setup();
    renderWithProviders(
      <ReportRunner
        type="party-ledger"
        params={{ partyId: 'p1' }}
        onParamsChange={vi.fn()}
        autoRun
      />,
      { preloadedState: signedIn() }
    );
    const preview = screen.getByRole('button', { name: 'Preview' });
    expect(preview).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Download PDF' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Download CSV' })).toBeDisabled();
    expect(screen.getByText('Pick: From date, To date')).toBeInTheDocument();
    expect(preview).toHaveAccessibleDescription('Pick: From date, To date');
    await new Promise(r => setTimeout(r, 50));
    expect(calls.data).toBe(0);
  });

  it('previews on mount with autoRun when params are complete', async () => {
    const calls = setup();
    renderWithProviders(
      <ReportRunner type="party-ledger" params={complete} onParamsChange={vi.fn()} autoRun />,
      { preloadedState: signedIn() }
    );
    expect(await screen.findByText('Bill B-0001')).toBeInTheDocument();
    expect(calls.data).toBe(1);
  });

  it('previews on click', async () => {
    setup();
    const { user } = renderWithProviders(
      <ReportRunner type="party-ledger" params={complete} onParamsChange={vi.fn()} />,
      { preloadedState: signedIn() }
    );
    expect(screen.queryByText('Bill B-0001')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Preview' }));
    expect(await screen.findByText('Bill B-0001')).toBeInTheDocument();
  });

  it('downloads the PDF with the report params', async () => {
    const calls = setup();
    const { user } = renderWithProviders(
      <ReportRunner type="party-ledger" params={complete} onParamsChange={vi.fn()} />,
      { preloadedState: signedIn() }
    );
    await user.click(screen.getByRole('button', { name: 'Download PDF' }));
    await waitFor(() => expect(new URLSearchParams(calls.pdf).get('from')).toBe('2026-04-01'));
  });

  it('offers Excel only for table reports and downloads it as .xlsx', async () => {
    setup();
    let xlsx = '';
    server.use(
      http.get(apiUrl('/businesses/biz-1/reports/stock-summary/xlsx'), ({ request }) => {
        xlsx = new URL(request.url).pathname;
        return new Response('PK', {
          headers: {
            'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          },
        });
      })
    );
    const { user, unmount } = renderWithProviders(
      <ReportRunner type="party-ledger" params={complete} onParamsChange={vi.fn()} />,
      { preloadedState: signedIn() }
    );
    expect(screen.queryByRole('button', { name: 'Download Excel' })).not.toBeInTheDocument();
    unmount();
    renderWithProviders(
      <ReportRunner type="stock-summary" params={{}} onParamsChange={vi.fn()} />,
      { preloadedState: signedIn() }
    );
    await user.click(screen.getByRole('button', { name: 'Download Excel' }));
    await waitFor(() => expect(xlsx).toMatch(/stock-summary\/xlsx$/));
  });

  it('runs a locked party report with that party', async () => {
    const calls = setup();
    renderWithProviders(
      <ReportRunner
        type="party-ledger"
        params={{ from: '2026-04-01', to: '2026-04-30' }}
        lockedPartyId="p1"
        onParamsChange={vi.fn()}
        autoRun
      />,
      { preloadedState: signedIn() }
    );
    expect(await screen.findByText('Bill B-0001')).toBeInTheDocument();
    expect(calls.data).toBe(1);
    expect(screen.queryByRole('combobox', { name: /^Party/ })).not.toBeInTheDocument();
  });

  it('shows server error message', async () => {
    setup();
    server.use(
      http.get(apiUrl(`${BASE}/data`), () =>
        HttpResponse.json(
          { success: false, error: { code: 'NOT_FOUND', message: 'Party not found' } },
          { status: 404 }
        )
      )
    );
    renderWithProviders(
      <ReportRunner type="party-ledger" params={complete} onParamsChange={vi.fn()} autoRun />,
      { preloadedState: signedIn() }
    );
    expect(await screen.findByText(/Party not found/)).toBeInTheDocument();
  });
});
