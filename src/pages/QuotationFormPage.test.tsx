import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { Route, Routes, useLocation } from 'react-router-dom';
import { QuotationFormPage } from './QuotationFormPage';
import { renderWithProviders, signedIn } from '../test/render';
import { server } from '../test/msw/server';
import { apiUrl, ok, pagedOk } from '../test/msw/handlers';
import type { Inventory, Party, Quotation } from '../types';

const Q = '/businesses/biz-1/quotations';

const items = [
  {
    _id: 'i1',
    code: 'CUP2',
    name: 'Cuplock 2m',
    category: 'Scaffolding',
    unit: 'pcs',
    defaultRatePerDay: 5,
    damageRate: 400,
    costPrice: 1450,
    isActive: true,
  },
] as Inventory[];

const parties = [
  {
    _id: 'p1',
    code: 'MEH',
    name: 'Mehta Builders',
    roles: ['client'],
    contact: { person: 'Ravi', phone: '98200' },
    sites: [{ code: 'S1', address: 'Plot 12' }],
    agreements: [],
    isActive: true,
  },
] as unknown as Party[];

const quote = (over: Partial<Quotation> = {}) =>
  ({
    _id: 'q1',
    id: 'q1',
    quotationNumber: 'QT/2026-27/0004',
    revision: 1,
    partyId: 'p1',
    partyCode: 'MEH',
    partyName: 'Mehta Builders',
    siteCode: 'S1',
    quoteDate: '2026-12-01T00:00:00.000Z',
    validUntil: '2026-12-31T00:00:00.000Z',
    startDate: '2027-01-01T00:00:00.000Z',
    terms: { billingCycle: 'monthly', paymentDueDays: 15 },
    rates: [{ itemId: 'i1', ratePerDay: 5, damageRate: 400, shortRate: 1450 }],
    termsText: 'Saved terms',
    notes: '',
    status: 'quotation',
    displayStatus: 'quotation',
    siteHasActiveAgreement: false,
    otherOpenQuotesOnSite: [],
    ...over,
  }) as Quotation;

function useApi(q: Quotation = quote(), openQuotes: Quotation[] = []) {
  server.use(
    http.get(apiUrl('/businesses'), () => ok([])),
    http.get(apiUrl('/businesses/biz-1/parties'), ({ request }) => pagedOk(parties, request)),
    http.get(apiUrl('/businesses/biz-1/inventory'), ({ request }) => pagedOk(items, request)),
    http.get(apiUrl(Q), ({ request }) => pagedOk(openQuotes, request)),
    http.get(apiUrl(`${Q}/q1`), () => ok(q))
  );
}

function capture(method: 'post' | 'patch', path: string, reply: () => Response) {
  const bodies: unknown[] = [];
  server.use(
    http[method](apiUrl(path), async ({ request }) => {
      bodies.push(await request.json());
      return reply();
    })
  );
  return bodies;
}

function Where() {
  const loc = useLocation();
  return <div data-testid="where">{`${loc.pathname}${loc.search}`}</div>;
}

function renderPage(route: string) {
  return renderWithProviders(
    <Routes>
      <Route path="/quotations/new" element={<QuotationFormPage />} />
      <Route path="/quotations/:id/edit" element={<QuotationFormPage />} />
      <Route path="*" element={<Where />} />
    </Routes>,
    { preloadedState: signedIn(), route }
  );
}

const save = () => screen.getByRole('button', { name: /^(create|save) quotation$/i });

describe('QuotationFormPage', () => {
  it('creates a quotation and opens it', async () => {
    useApi();
    const bodies = capture('post', Q, () => ok(quote({ _id: 'q9' })));
    const { user } = renderPage('/quotations/new');
    expect(await screen.findByRole('heading', { name: 'New quotation', level: 1 })).toBeVisible();
    await user.type(await screen.findByRole('combobox', { name: /^party/i }), 'MEH');
    await user.click(await screen.findByRole('option', { name: /Mehta Builders/ }));
    await user.selectOptions(screen.getByRole('combobox', { name: /^site$/i }), 'S1');
    await user.click(screen.getByRole('checkbox', { name: /scaffolding/i }));
    await user.click(save());
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/quotations/q9'));
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toMatchObject({ partyId: 'p1', siteCode: 'S1' });
  });

  it('shows a create error from the server and stays on the form', async () => {
    useApi();
    capture('post', Q, () =>
      HttpResponse.json(
        { success: false, error: { code: 'VALIDATION_ERROR', message: 'Party is not a client' } },
        { status: 400 }
      )
    );
    const { user } = renderPage('/quotations/new');
    await user.type(await screen.findByRole('combobox', { name: /^party/i }), 'MEH');
    await user.click(await screen.findByRole('option', { name: /Mehta Builders/ }));
    await user.selectOptions(screen.getByRole('combobox', { name: /^site$/i }), 'S1');
    await user.click(screen.getByRole('checkbox', { name: /scaffolding/i }));
    await user.click(save());
    expect(await screen.findByText('Party is not a client')).toBeInTheDocument();
    expect(screen.queryByTestId('where')).not.toBeInTheDocument();
  });

  it('an unchanged edit sends nothing and goes back to the quote', async () => {
    useApi();
    const bodies = capture('patch', `${Q}/q1`, () => ok(quote()));
    const { user } = renderPage('/quotations/q1/edit');
    expect(
      await screen.findByRole('heading', { name: 'Edit QT/2026-27/0004', level: 1 })
    ).toBeVisible();
    expect(await screen.findByLabelText(/terms and conditions/i)).toHaveValue('Saved terms');
    await user.click(save());
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/quotations/q1'));
    expect(bodies).toEqual([]);
  });

  it('an edit sends only the changes and lists other open quotes on the site', async () => {
    useApi(quote(), [quote(), quote({ _id: 'q7', quotationNumber: 'QT/2026-27/0007' })]);
    const bodies = capture('patch', `${Q}/q1`, () => ok(quote()));
    const { user } = renderPage('/quotations/q1/edit');
    expect(await screen.findByText(/QT\/2026-27\/0007/)).toBeInTheDocument();
    await user.type(await screen.findByLabelText(/internal notes/i), 'Call Monday');
    await user.click(save());
    await waitFor(() => expect(bodies).toEqual([{ notes: 'Call Monday' }]));
    expect(await screen.findByTestId('where')).toHaveTextContent('/quotations/q1');
  });

  it('cancel goes back to the quote', async () => {
    useApi();
    const { user } = renderPage('/quotations/q1/edit');
    await screen.findByLabelText(/terms and conditions/i);
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/quotations/q1');
  });

  it('refuses to edit an expired quote', async () => {
    useApi(quote({ displayStatus: 'expired' }));
    renderPage('/quotations/q1/edit');
    expect(await screen.findByText(/has expired/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /save quotation/i })).not.toBeInTheDocument();
  });

  it('refuses to edit a declined quote', async () => {
    useApi(quote({ displayStatus: 'declined', status: 'declined' }));
    renderPage('/quotations/q1/edit');
    expect(await screen.findByText('Only open quotations can be edited.')).toBeInTheDocument();
    const back = screen.getByRole('link', { name: 'Back to QT/2026-27/0004' });
    expect(back).toHaveAttribute('href', '/quotations/q1');
  });

  it('shows a load error with retry', async () => {
    useApi();
    server.use(
      http.get(apiUrl(`${Q}/q1`), () =>
        HttpResponse.json(
          { success: false, error: { code: 'NOT_FOUND', message: 'Quotation not found' } },
          { status: 404 }
        )
      )
    );
    renderPage('/quotations/q1/edit');
    const alert = await screen.findByText(/Quotation not found/);
    expect(alert).toBeInTheDocument();
    expect(
      within(alert.closest('div')!.parentElement!).queryByRole('button', { name: /try again/i })
    ).toBeTruthy();
  });
});
