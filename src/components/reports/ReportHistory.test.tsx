import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { ReportHistory } from './ReportHistory';
import { renderWithProviders, signedIn } from '../../test/render';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';
import type { ReportRun } from '../../types';

vi.mock('../../utils/download', () => ({ saveBlob: vi.fn() }));

const RUNS = '/businesses/biz-1/reports/runs';

const run: ReportRun = {
  _id: 'r1',
  type: 'party-ledger',
  params: { partyId: 'p1', from: '2026-04-01', to: '2026-04-30' },
  title: 'Mehta Builders · 01 Apr 2026 – 30 Apr 2026',
  lastRunAt: '2026-12-04T10:00:00.000Z',
  lastRunBy: { userId: 'u1', name: 'Asha Patel' },
  lastFormat: 'pdf',
  runCount: 3,
};

const paged = (rows: ReportRun[]) =>
  HttpResponse.json({
    success: true,
    data: rows,
    pagination: {
      page: 1,
      pageSize: 20,
      total: rows.length,
      totalPages: 1,
      hasNext: false,
      hasPrev: false,
    },
    message: 'ok',
    timestamp: '',
  });

function setup(initial: ReportRun[] = [run]) {
  let rows = initial;
  const seen = { search: '', pdf: '' };
  server.use(
    http.get(apiUrl('/businesses'), () => ok([])),
    http.get(apiUrl(RUNS), ({ request }) => {
      seen.search = new URL(request.url).search;
      return paged(rows);
    }),
    http.delete(apiUrl(`${RUNS}/r1`), () => {
      rows = [];
      return ok(null);
    }),
    http.get(apiUrl('/businesses/biz-1/reports/party-ledger/pdf'), ({ request }) => {
      seen.pdf = new URL(request.url).search;
      return new Response('%PDF', { headers: { 'Content-Type': 'application/pdf' } });
    })
  );
  return seen;
}

describe('ReportHistory', () => {
  it('lists runs with who ran them and how often', async () => {
    setup();
    renderWithProviders(<ReportHistory onOpen={vi.fn()} />, { preloadedState: signedIn() });
    const table = await screen.findByRole('table', { name: 'Recent reports' });
    expect(within(table).getByText('Party ledger')).toBeInTheDocument();
    expect(within(table).getByText(run.title)).toBeInTheDocument();
    expect(within(table).getByText('Asha Patel')).toBeInTheDocument();
    expect(within(table).getByText('3')).toBeInTheDocument();
  });

  it('filters the history by party', async () => {
    const seen = setup();
    renderWithProviders(<ReportHistory partyId="p1" onOpen={vi.fn()} />, {
      preloadedState: signedIn(),
    });
    await screen.findByRole('table', { name: 'Recent reports' });
    expect(new URLSearchParams(seen.search).get('partyId')).toBe('p1');
  });

  it('Generate again opens the run', async () => {
    setup();
    const onOpen = vi.fn();
    const { user } = renderWithProviders(<ReportHistory onOpen={onOpen} />, {
      preloadedState: signedIn(),
    });
    const table = await screen.findByRole('table', { name: 'Recent reports' });
    await user.click(within(table).getByRole('button', { name: 'Generate again' }));
    expect(onOpen).toHaveBeenCalledWith(run);
  });

  it('downloads the PDF of a run with its saved filters', async () => {
    const seen = setup();
    const { user } = renderWithProviders(<ReportHistory onOpen={vi.fn()} />, {
      preloadedState: signedIn(),
    });
    const table = await screen.findByRole('table', { name: 'Recent reports' });
    await user.click(within(table).getByRole('button', { name: 'More actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Download PDF' }));
    await waitFor(() => expect(new URLSearchParams(seen.pdf).get('partyId')).toBe('p1'));
  });

  it('removes a run after confirming', async () => {
    setup();
    const { user } = renderWithProviders(<ReportHistory onOpen={vi.fn()} />, {
      preloadedState: signedIn(),
    });
    const table = await screen.findByRole('table', { name: 'Recent reports' });
    await user.click(within(table).getByRole('button', { name: 'More actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Remove from history' }));
    await user.click(await screen.findByRole('button', { name: 'Remove' }));
    expect(await screen.findByText('No reports generated yet')).toBeInTheDocument();
  });

  it('goes back a page when the last run of the last page is removed', async () => {
    let rows = Array.from({ length: 21 }, (_, i) => ({
      ...run,
      _id: `r${i + 1}`,
      title: `Run ${i + 1}`,
    }));
    server.use(
      http.get(apiUrl('/businesses'), () => ok([])),
      http.get(apiUrl(RUNS), ({ request }) => {
        const page = Number(new URL(request.url).searchParams.get('page') ?? 1);
        return HttpResponse.json({
          success: true,
          data: rows.slice((page - 1) * 20, page * 20),
          pagination: { page, pageSize: 20, total: rows.length },
          message: 'ok',
          timestamp: '',
        });
      }),
      http.delete(apiUrl(`${RUNS}/r21`), () => {
        rows = rows.slice(0, 20);
        return ok(null);
      })
    );
    const { user } = renderWithProviders(<ReportHistory onOpen={vi.fn()} />, {
      preloadedState: signedIn(),
    });
    await screen.findAllByText('Run 1');
    await user.click(screen.getAllByRole('button', { name: /next/i })[0]);
    const table = await screen.findByRole('table', { name: 'Recent reports' });
    await within(table).findByText('Run 21');
    await user.click(within(table).getByRole('button', { name: 'More actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Remove from history' }));
    await user.click(await screen.findByRole('button', { name: 'Remove' }));
    expect((await screen.findAllByText('Run 1')).length).toBeGreaterThan(0);
    expect(screen.queryByText('No reports generated yet')).not.toBeInTheDocument();
  });

  it('shows an empty state', async () => {
    setup([]);
    renderWithProviders(<ReportHistory onOpen={vi.fn()} />, { preloadedState: signedIn() });
    expect(await screen.findByText('No reports generated yet')).toBeInTheDocument();
  });
});
