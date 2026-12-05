import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { Route, Routes, useLocation } from 'react-router-dom';
import { ConvertQuotationDialog } from './ConvertQuotationDialog';
import { renderWithProviders, signedIn } from '../../test/render';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';
import type { Party, Quotation } from '../../types';

const CONVERT = '/businesses/biz-1/quotations/q1/convert';

const quote = (over: Partial<Quotation> = {}) =>
  ({
    _id: 'q1',
    id: 'q1',
    quotationNumber: 'QT/2026-27/0004',
    revision: 1,
    partyId: 'p1',
    partyName: 'Mehta Builders',
    siteCode: 'S1',
    startDate: '2026-12-10T00:00:00.000Z',
    quoteDate: '2026-12-01T00:00:00.000Z',
    validUntil: '2026-12-31T00:00:00.000Z',
    rates: [],
    displayStatus: 'quotation',
    status: 'quotation',
    siteHasActiveAgreement: false,
    otherOpenQuotesOnSite: [],
    ...over,
  }) as unknown as Quotation;

const party = {
  _id: 'p1',
  name: 'Mehta Builders',
  sites: [{ code: 'S1', address: 'Plot 4' }],
  agreements: [
    { agreementId: 'AGR-OLD', siteCode: 'S2', status: 'active', startDate: '2026-01-01' },
    { agreementId: 'AGR-001', siteCode: 's1', status: 'active', startDate: '2026-04-01' },
  ],
} as unknown as Party;

function Where() {
  return <div data-testid="where">{useLocation().pathname}</div>;
}

function capture(reply: (dryRun: boolean) => Response) {
  const calls: Array<{ dryRun: boolean; body: unknown }> = [];
  server.use(
    http.post(apiUrl(CONVERT), async ({ request }) => {
      const dryRun = new URL(request.url).searchParams.get('dryRun') === 'true';
      calls.push({ dryRun, body: await request.json().catch(() => null) });
      return reply(dryRun);
    }),
    http.get(apiUrl('/businesses/biz-1/parties/p1'), () => ok(party))
  );
  return calls;
}

const emptyReport = { affected: [], negative: [], requiresReason: false, blocked: null };
const converted = quote({ status: 'converted', displayStatus: 'converted', agreementId: 'AGR-9' });

function renderDialog(q: Quotation, onClose = () => {}) {
  return renderWithProviders(
    <Routes>
      <Route
        path="/quotations/q1"
        element={
          <ConvertQuotationDialog businessId="biz-1" quotation={q} isOpen onClose={onClose} />
        }
      />
      <Route path="*" element={<Where />} />
    </Routes>,
    { preloadedState: signedIn(), route: '/quotations/q1' }
  );
}

describe('ConvertQuotationDialog', () => {
  it('marks a quote on an empty site active and opens the new agreement', async () => {
    const calls = capture(dryRun => ok(dryRun ? { dryRun: true, report: emptyReport } : converted));
    const { user } = renderDialog(quote());
    const dialog = await screen.findByRole('dialog', { name: 'Mark active' });
    expect(within(dialog).getByLabelText(/Start date/)).toHaveValue('2026-12-10');
    expect(within(dialog).queryByText(/Replaces agreement/)).not.toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Mark active' }));
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/agreements/AGR-9'));
    expect(calls).toEqual([
      { dryRun: true, body: { startDate: '2026-12-10' } },
      { dryRun: false, body: { startDate: '2026-12-10' } },
    ]);
  });

  it('sends the start date the user picks', async () => {
    const calls = capture(dryRun => ok(dryRun ? { dryRun: true, report: emptyReport } : converted));
    const { user } = renderDialog(quote());
    const input = await screen.findByLabelText(/Start date/);
    await user.clear(input);
    await user.type(input, '2026-12-15');
    await user.click(screen.getByRole('button', { name: 'Mark active' }));
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[1].body).toEqual({ startDate: '2026-12-15' });
  });

  it('on a live site shows the replace notice and the impact dialog before saving', async () => {
    const report = {
      affected: [{ billId: 'b1', billNumber: 'INV-1', status: 'draft', issued: false }],
      negative: [],
      requiresReason: false,
      blocked: null,
    };
    const calls = capture(dryRun => ok(dryRun ? { dryRun: true, report } : converted));
    const { user } = renderDialog(
      quote({ siteHasActiveAgreement: true, otherOpenQuotesOnSite: ['QT/2026-27/0005'] })
    );
    expect(
      await screen.findByText('Replaces agreement AGR-001 from 10 Dec', { exact: false })
    ).toBeInTheDocument();
    expect(screen.getByText(/QT\/2026-27\/0005/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Mark active' }));
    expect(await screen.findByText('Not sent yet (1)')).toBeInTheDocument();
    expect(calls).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Save change' }));
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/agreements/AGR-9'));
    expect(calls.map(c => c.dryRun)).toEqual([true, false]);
  });

  it('shows the server refusal (held items) and stays open', async () => {
    capture(() =>
      HttpResponse.json(
        {
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Items still at the site must stay on the quotation: Prop (4)',
            details: { items: [] },
          },
        },
        { status: 400 }
      )
    );
    const { user } = renderDialog(quote());
    await user.click(await screen.findByRole('button', { name: 'Mark active' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Items still at the site must stay on the quotation: Prop (4)'
    );
    expect(screen.getByRole('dialog', { name: 'Mark active' })).toBeInTheDocument();
  });

  it('requires a start date', async () => {
    const calls = capture(() => ok(converted));
    const { user } = renderDialog(quote());
    await user.clear(await screen.findByLabelText(/Start date/));
    await user.click(screen.getByRole('button', { name: 'Mark active' }));
    expect(await screen.findByText('Pick a start date')).toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });
});
