import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { Route, Routes, useLocation } from 'react-router-dom';
import { QuotationDetailPage } from './QuotationDetailPage';
import { renderWithProviders, signedIn } from '../test/render';
import { actAs } from '../test/role';
import { server } from '../test/msw/server';
import { apiUrl, ok, pagedOk } from '../test/msw/handlers';
import type { Inventory, Quotation, QuotationDisplayStatus } from '../types';
import { fixToday } from '../test/today';

fixToday('2026-12-31T10:00:00Z');

const BASE = '/businesses/biz-1/quotations/q1';

const quote = (over: Partial<Quotation> = {}) =>
  ({
    _id: 'q1',
    id: 'q1',
    businessId: 'biz-1',
    quotationNumber: 'QT/2026-27/0004',
    revision: 1,
    partyId: 'p1',
    partyName: 'Mehta Builders',
    partyCode: 'MB',
    siteCode: 'S1',
    siteAddress: 'Plot 4, Ring Road',
    quoteDate: '2026-12-01T00:00:00.000Z',
    validUntil: '2026-12-31T00:00:00.000Z',
    startDate: '2026-12-10T00:00:00.000Z',
    terms: { billingCycle: 'monthly', paymentDueDays: 15, deliveryCartage: 500 },
    rates: [{ itemId: 'i1', ratePerDay: 2.5, damageRate: 120, shortRate: 900 }],
    termsText: 'Valid for 30 days.\nGST extra.',
    notes: 'Call before delivery',
    status: 'quotation',
    displayStatus: 'quotation',
    siteHasActiveAgreement: false,
    otherOpenQuotesOnSite: [],
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...over,
  }) as Quotation;

const inventory = [
  { _id: 'i1', code: 'PR-1', name: 'Prop 3m', category: 'Props', unit: 'pcs', isActive: true },
] as Inventory[];

function useApi(q: Quotation = quote()) {
  server.use(
    http.get(apiUrl('/businesses'), () => ok([])),
    http.get(apiUrl(BASE), () => ok(q)),
    http.get(apiUrl('/businesses/biz-1/inventory'), ({ request }) => pagedOk(inventory, request)),
    http.get(apiUrl('/businesses/biz-1/parties/p1'), () =>
      ok({
        _id: 'p1',
        agreements: [{ agreementId: 'AGR-001', siteCode: 'S1', status: 'active' }],
      })
    )
  );
}

function capture(method: 'patch' | 'post' | 'delete', path: string, reply: () => Response) {
  const bodies: unknown[] = [];
  server.use(
    http[method](apiUrl(path), async ({ request }) => {
      bodies.push(await request.json().catch(() => null));
      return reply();
    })
  );
  return bodies;
}

function Where() {
  const loc = useLocation();
  return <div data-testid="where">{`${loc.pathname}${loc.search}`}</div>;
}

function renderPage() {
  return renderWithProviders(
    <Routes>
      <Route path="/quotations/:id" element={<QuotationDetailPage />} />
      <Route path="*" element={<Where />} />
    </Routes>,
    { preloadedState: signedIn(), route: '/quotations/q1' }
  );
}

const withStatus = (displayStatus: QuotationDisplayStatus, over: Partial<Quotation> = {}) =>
  quote({
    displayStatus,
    status: displayStatus === 'expired' ? 'quotation' : (displayStatus as Quotation['status']),
    ...over,
  });

async function moreItems(user: ReturnType<typeof renderPage>['user']) {
  await user.click(screen.getByRole('button', { name: 'More actions' }));
  return screen.getAllByRole('menuitem').map(m => m.textContent);
}

afterEach(() => vi.restoreAllMocks());

describe('QuotationDetailPage', () => {
  it('shows the quote: number, status, party, dates, charges, rates and terms', async () => {
    useApi(quote({ revision: 3 }));
    renderPage();
    expect(
      await screen.findByRole('heading', { name: 'QT/2026-27/0004 · Rev 3', level: 1 })
    ).toBeVisible();
    expect(screen.getAllByText('Quotation').length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: 'Mehta Builders' })[0]).toHaveAttribute(
      'href',
      '/parties/p1'
    );
    expect(screen.getByText('Plot 4, Ring Road')).toBeVisible();
    expect(screen.getAllByText('31 Dec').length).toBeGreaterThan(0);
    expect(screen.getByText('₹500')).toBeVisible();
    const rates = await screen.findByRole('table', { name: 'Items and rates' });
    expect(await within(rates).findByText('Prop 3m')).toBeVisible();
    expect(within(rates).getByText('₹2.50')).toBeVisible();
    expect(within(rates).getByText('₹120')).toBeVisible();
    expect(within(rates).getByText('₹900')).toBeVisible();
    expect(screen.getByText('Valid for 30 days.')).toBeVisible();
    expect(screen.getByText('GST extra.')).toBeVisible();
    expect(screen.getByText('Call before delivery')).toBeVisible();
  });

  it('an open quote offers Mark active, Edit and the full More menu', async () => {
    useApi();
    const { user } = renderPage();
    expect(await screen.findByRole('button', { name: 'Mark active' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Edit' })).toBeVisible();
    expect(await moreItems(user)).toEqual(['Download PDF', 'Duplicate', 'Decline', 'Delete']);
  });

  it('an expired quote offers Extend validity, no Edit', async () => {
    useApi(withStatus('expired'));
    const { user } = renderPage();
    expect(await screen.findByRole('button', { name: 'Extend validity' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mark active' })).not.toBeInTheDocument();
    expect(await moreItems(user)).toEqual(['Download PDF', 'Duplicate', 'Decline', 'Delete']);
  });

  it('a declined quote only offers its PDF and Duplicate', async () => {
    useApi(withStatus('declined', { declineReason: 'Went elsewhere' }));
    const { user } = renderPage();
    await screen.findByRole('heading', { name: 'QT/2026-27/0004', level: 1 });
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mark active' })).not.toBeInTheDocument();
    expect(screen.getByText('Went elsewhere')).toBeVisible();
    expect(await moreItems(user)).toEqual(['Download PDF', 'Duplicate']);
  });

  it('a converted quote reads Active and links to its agreement', async () => {
    useApi(withStatus('converted', { agreementId: 'AGR-9' }));
    const { user } = renderPage();
    await screen.findByRole('heading', { name: 'QT/2026-27/0004', level: 1 });
    expect(screen.getAllByText('Active').length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: 'AGR-9' })[0]).toHaveAttribute(
      'href',
      '/agreements/AGR-9'
    );
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(await moreItems(user)).toEqual(['Download PDF', 'Duplicate']);
  });

  it('downloads the PDF under the quote number', async () => {
    useApi();
    server.use(
      http.get(
        apiUrl(`${BASE}/pdf`),
        () => new HttpResponse('%PDF', { headers: { 'Content-Type': 'application/pdf' } })
      )
    );
    const revokeObjectURL = vi.fn();
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:q'), revokeObjectURL });
    const names: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement
    ) {
      names.push(this.download);
    });
    const { user } = renderPage();
    await screen.findByRole('button', { name: 'Mark active' });
    await user.click(screen.getByRole('button', { name: 'More actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Download PDF' }));
    await waitFor(() => expect(revokeObjectURL).toHaveBeenCalledWith('blob:q'));
    expect(names).toEqual(['quotation-QT-2026-27-0004.pdf']);
  });

  it('Edit opens the edit page', async () => {
    useApi();
    const { user } = renderPage();
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/quotations/q1/edit');
  });

  it('extends an expired quote with only validUntil', async () => {
    useApi(withStatus('expired'));
    const bodies = capture('patch', BASE, () => ok(quote()));
    const { user } = renderPage();
    await user.click(await screen.findByRole('button', { name: 'Extend validity' }));
    const dialog = screen.getByRole('dialog', { name: 'Extend validity' });
    const input = within(dialog).getByLabelText(/Valid until/);
    await user.clear(input);
    await user.type(input, '2027-01-31');
    await user.click(within(dialog).getByRole('button', { name: 'Extend validity' }));
    await waitFor(() => expect(bodies).toEqual([{ validUntil: '2027-01-31' }]));
    expect(await screen.findByText('Validity extended')).toBeInTheDocument();
  });

  it('declines with an optional reason', async () => {
    useApi();
    const bodies = capture('post', `${BASE}/decline`, () => ok(quote()));
    const { user } = renderPage();
    await screen.findByRole('button', { name: 'Mark active' });
    await user.click(screen.getByRole('button', { name: 'More actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Decline' }));
    const dialog = screen.getByRole('dialog', { name: 'Decline quotation' });
    await user.type(within(dialog).getByLabelText(/Reason/), 'Price too high');
    await user.click(within(dialog).getByRole('button', { name: 'Decline quotation' }));
    await waitFor(() => expect(bodies).toEqual([{ reason: 'Price too high' }]));
    expect(await screen.findByText('Quotation declined')).toBeInTheDocument();
  });

  it('duplicates and opens the copy', async () => {
    useApi();
    const copy = quote({ _id: 'q2', id: 'q2', quotationNumber: 'QT/2026-27/0005' });
    capture('post', `${BASE}/duplicate`, () => ok(copy));
    server.use(http.get(apiUrl('/businesses/biz-1/quotations/q2'), () => ok(copy)));
    const { user } = renderPage();
    await screen.findByRole('button', { name: 'Mark active' });
    await user.click(screen.getByRole('button', { name: 'More actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Duplicate' }));
    expect(await screen.findByRole('heading', { name: 'QT/2026-27/0005', level: 1 })).toBeVisible();
    expect(screen.getByText('Quotation duplicated')).toBeInTheDocument();
  });

  it('deletes after a confirm and returns to the quotations list', async () => {
    useApi();
    const bodies = capture('delete', BASE, () => ok(null));
    const { user } = renderPage();
    await screen.findByRole('button', { name: 'Mark active' });
    await user.click(screen.getByRole('button', { name: 'More actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete quotation?' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete quotation' }));
    await waitFor(() =>
      expect(screen.getByTestId('where')).toHaveTextContent('/agreements?tab=quotations')
    );
    expect(bodies).toHaveLength(1);
  });

  it('shows an action error from the server', async () => {
    useApi();
    capture('post', `${BASE}/duplicate`, () =>
      HttpResponse.json(
        { success: false, error: { code: 'X', message: 'Duplicate failed' } },
        { status: 500 }
      )
    );
    const { user } = renderPage();
    await screen.findByRole('button', { name: 'Mark active' });
    await user.click(screen.getByRole('button', { name: 'More actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Duplicate' }));
    expect(await screen.findByText('Duplicate failed')).toBeInTheDocument();
  });

  it('opens Mark active from the primary action', async () => {
    useApi(quote({ siteHasActiveAgreement: true }));
    const { user } = renderPage();
    await user.click(await screen.findByRole('button', { name: 'Mark active' }));
    expect(screen.getByRole('dialog', { name: 'Mark active' })).toBeInTheDocument();
    expect(await screen.findByText(/Replaces agreement AGR-001/)).toBeInTheDocument();
  });
});

describe('QuotationDetailPage for the CA (viewer)', () => {
  it('downloads the quotation and changes nothing', async () => {
    actAs('viewer');
    useApi();
    const { user } = renderPage();
    await user.click(await screen.findByRole('button', { name: 'More actions' }));
    expect(screen.getAllByRole('menuitem').map(i => i.textContent)).toEqual(['Download PDF']);
    expect(screen.queryByRole('button', { name: 'Mark active' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
  });
});
