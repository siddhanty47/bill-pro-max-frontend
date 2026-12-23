import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { Route, Routes } from 'react-router-dom';
import { AgreementDetailPage } from './AgreementDetailPage';
import { renderWithProviders, signedIn } from '../test/render';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';
import type { AgreementWithParty, DepositSiteSummary, PartyDeposits } from '../types';

const BASE = '/businesses/biz-1/agreements/AG-001';
const agreement: AgreementWithParty = {
  agreementId: 'AG-001',
  siteCode: 'S1',
  partyId: 'p1',
  partyName: 'Mehta Builders',
  startDate: '2025-04-01T00:00:00.000Z',
  status: 'active',
  terms: { billingCycle: 'monthly', paymentDueDays: 30, securityDeposit: 10000 },
  rates: [],
  createdAt: '2025-03-20T10:00:00.000Z',
};
const site = (over: Partial<DepositSiteSummary>): DepositSiteSummary => ({
  siteCode: 'S1',
  purpose: 'security',
  agreed: 0,
  received: 0,
  refunded: 0,
  adjusted: 0,
  held: 0,
  short: 0,
  ...over,
});
const paged = <T,>(data: T[]) =>
  HttpResponse.json({
    success: true,
    data,
    pagination: { page: 1, pageSize: 100, total: data.length, totalPages: 1 },
  });

function useApi(sites: DepositSiteSummary[]) {
  const deposits: PartyDeposits = { entries: [], summary: { sites, totalHeld: 0, advanceHeld: 0 } };
  server.use(
    http.get(apiUrl('/businesses'), () => ok([])),
    http.get(apiUrl('/businesses/biz-1/inventory'), () => paged([])),
    http.get(apiUrl(BASE), () => ok(agreement)),
    http.get(apiUrl(`${BASE}/rates`), () => ok([])),
    http.get(apiUrl('/businesses/biz-1/challans/items-with-party/p1'), () => ok([])),
    http.get(apiUrl('/businesses/biz-1/challans'), () => paged([])),
    http.get(apiUrl('/businesses/biz-1/agreements'), () => ok([agreement])),
    http.get(apiUrl('/businesses/biz-1/parties/p1/deposits'), () => ok(deposits))
  );
}

function renderPage() {
  return renderWithProviders(
    <Routes>
      <Route path="/agreements/:agreementId" element={<AgreementDetailPage />} />
    </Routes>,
    { preloadedState: signedIn(), route: '/agreements/AG-001' }
  );
}

describe('AgreementDetailPage security deposit', () => {
  it('shows required, received, refunded, held and pending for its site', async () => {
    useApi([
      site({ siteCode: 'S2', agreed: 99999, received: 1 }),
      site({ agreed: 10000, received: 5000, held: 5000, short: 5000 }),
      site({ purpose: 'advance', received: 777, held: 777 }),
    ]);
    renderPage();
    const heading = await screen.findByRole('heading', { name: 'Security deposit' });
    const section = heading.closest('section')!;
    const row = (label: string) => within(section).getByText(label).closest('div')!;
    // Required shows from the agreement at once; the rest once the deposits load
    await within(row('Received')).findByText('₹5,000');
    expect(within(row('Required')).getByText('₹10,000')).toHaveClass('mono');
    expect(within(row('Received')).getByText('₹5,000')).toBeVisible();
    expect(within(row('Refunded')).getByText('₹0')).toBeVisible();
    expect(within(row('Held')).getByText('₹5,000')).toBeVisible();
    expect(within(row('Pending')).getByText('₹5,000')).toBeVisible();
    expect(within(section).getByRole('link', { name: 'Party deposits' })).toHaveAttribute(
      'href',
      '/parties/p1'
    );
    const terms = screen.getByRole('heading', { name: 'Terms' }).closest('section')!;
    expect(within(terms).queryByText('Security deposit')).not.toBeInTheDocument();
  });

  it('shows the required amount even before any deposit entry', async () => {
    useApi([]);
    renderPage();
    const section = (await screen.findByRole('heading', { name: 'Security deposit' })).closest(
      'section'
    )!;
    expect(within(section).getAllByText('₹10,000')).toHaveLength(2); // required and pending
  });
});
