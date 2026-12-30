import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { Route, Routes, useLocation } from 'react-router-dom';
import { AgreementsPage } from './AgreementsPage';
import { renderWithProviders, signedIn } from '../test/render';
import { server } from '../test/msw/server';
import { apiUrl, ok, pagedOk } from '../test/msw/handlers';
import type { AgreementWithParty, Quotation } from '../types';

const agreement = (over: Partial<AgreementWithParty>) =>
  ({
    agreementId: 'AGR-001',
    siteCode: 'S1',
    partyId: 'p1',
    partyName: 'Mehta Builders',
    startDate: '2020-04-01T00:00:00.000Z',
    endDate: '2020-12-31T00:00:00.000Z',
    status: 'active',
    terms: { billingCycle: 'monthly', paymentDueDays: 15 },
    rates: [{}, {}, {}],
    ...over,
  }) as unknown as AgreementWithParty;

const defaults = [
  agreement({}),
  agreement({
    agreementId: 'AGR-002',
    siteCode: 'TOWER',
    siteAddress: 'Sector 150, Noida',
    partyName: 'Om Constructions',
    status: 'expired',
    endDate: undefined,
  }),
];

function useApi(rows: AgreementWithParty[] = defaults) {
  server.use(
    http.get(apiUrl('/businesses'), () => ok([{ _id: 'biz-1', name: 'Patel Scaffold Co.' }])),
    http.get(apiUrl('/businesses/biz-1/agreements'), () => ok(rows))
  );
}

function Where() {
  return <div data-testid="where">{useLocation().pathname}</div>;
}

function renderPage(route = '/') {
  return renderWithProviders(
    <Routes>
      <Route path="/" element={<AgreementsPage />} />
      <Route path="*" element={<Where />} />
    </Routes>,
    { preloadedState: signedIn(), route }
  );
}

const rowIds = () =>
  within(screen.getByRole('table'))
    .getAllByRole('row')
    .slice(1)
    .map(r => within(r).getAllByRole('cell')[0].textContent);

describe('AgreementsPage', () => {
  it('shows a spinner while loading', () => {
    useApi();
    renderPage();
    expect(screen.getByText('Loading agreements…')).toBeInTheDocument();
  });

  it('lists agreements with dates, terms and status', async () => {
    useApi();
    renderPage();
    const table = await screen.findByRole('table');
    expect(rowIds()).toEqual(['AGR-001', 'AGR-002']);
    const row = within(table).getByRole('row', { name: /AGR-001/ });
    expect(within(row).getByText('Mehta Builders')).toBeInTheDocument();
    expect(within(row).getByText('1 Apr 2020')).toBeInTheDocument();
    expect(within(row).getByText('31 Dec 2020')).toBeInTheDocument();
    expect(within(row).getByText('Monthly')).toBeInTheDocument();
    expect(within(row).getByText('15 days')).toBeInTheDocument();
    expect(within(row).getByText('3')).toBeInTheDocument();
    expect(within(row).getByText('Active')).toBeInTheDocument();
    const open = within(table).getByRole('row', { name: /AGR-002/ });
    expect(within(open).getByText('Expired')).toBeInTheDocument();
  });

  it("shows the site's full address under the party, else the site code", async () => {
    useApi();
    renderPage();
    const table = await screen.findByRole('table');
    const withAddress = within(table).getByRole('row', { name: /AGR-002/ });
    expect(within(withAddress).getByText('Om Constructions')).toBeInTheDocument();
    expect(within(withAddress).getByText('Sector 150, Noida')).toBeInTheDocument();
    const codeOnly = within(table).getByRole('row', { name: /AGR-001/ });
    expect(within(codeOnly).getAllByText('S1')).toHaveLength(2);
  });

  it('shows the newest start first and sorts by party and number', async () => {
    useApi([
      agreement({}),
      agreement({
        agreementId: 'AGR-002',
        partyName: 'Om Constructions',
        startDate: '2021-04-01T00:00:00.000Z',
      }),
    ]);
    const { user } = renderPage();
    await screen.findAllByText('AGR-001');
    expect(rowIds()).toEqual(['AGR-002', 'AGR-001']);
    const sort = screen.getByRole('combobox', { name: 'Sort' });
    await user.selectOptions(sort, 'Party A to Z');
    expect(rowIds()).toEqual(['AGR-001', 'AGR-002']);
    await user.selectOptions(sort, 'Agreement no. high to low');
    expect(rowIds()).toEqual(['AGR-002', 'AGR-001']);
  });

  it('filters by status', async () => {
    useApi();
    const { user } = renderPage();
    await screen.findByRole('table');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Status' }), 'expired');
    expect(rowIds()).toEqual(['AGR-002']);
  });

  it('searches by party, agreement id and site code', async () => {
    useApi();
    const { user } = renderPage();
    await screen.findByRole('table');
    const search = screen.getByRole('searchbox', { name: 'Search agreements' });
    await user.type(search, 'om cons');
    expect(rowIds()).toEqual(['AGR-002']);
    await user.clear(search);
    await user.type(search, 'agr-001');
    expect(rowIds()).toEqual(['AGR-001']);
    await user.clear(search);
    await user.type(search, 'tower');
    expect(rowIds()).toEqual(['AGR-002']);
    await user.clear(search);
    await user.type(search, 'sector 150');
    expect(rowIds()).toEqual(['AGR-002']);
  });

  it('focuses the search box on /', async () => {
    useApi();
    renderPage();
    await screen.findByRole('table');
    fireEvent.keyDown(document, { code: 'Slash', key: '/' });
    expect(screen.getByRole('searchbox', { name: 'Search agreements' })).toHaveFocus();
  });

  it('navigates to the agreement on row click', async () => {
    useApi();
    const { user } = renderPage();
    const table = await screen.findByRole('table');
    await user.click(within(table).getByText('Om Constructions'));
    expect(screen.getByTestId('where')).toHaveTextContent('/agreements/AGR-002');
  });

  it('shows an empty state pointing to parties', async () => {
    useApi([]);
    const { user } = renderPage();
    expect(await screen.findByText('No agreements yet')).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Go to parties' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/parties');
  });

  it('renders the phone list with party, site and start date', async () => {
    useApi();
    renderPage();
    await screen.findByRole('table');
    const list = screen.getByRole('list', { name: 'Agreements' });
    const item = within(list).getAllByRole('listitem')[0];
    expect(within(item).getByText('AGR-001')).toBeInTheDocument();
    expect(within(item).getByText('Mehta Builders')).toBeInTheDocument();
    expect(item).toHaveTextContent('S1');
    expect(item).toHaveTextContent('1 Apr 2020');
    expect(within(item).getByText('Active')).toBeInTheDocument();
  });

  it('shows a filtered-empty state', async () => {
    useApi();
    const { user } = renderPage();
    await screen.findByRole('table');
    await user.type(screen.getByRole('searchbox', { name: 'Search agreements' }), 'zzz');
    expect(screen.getByText('No agreements match these filters')).toBeInTheDocument();
  });

  it('shows an error with retry', async () => {
    server.use(
      http.get(apiUrl('/businesses'), () => ok([{ _id: 'biz-1', name: 'Patel Scaffold Co.' }])),
      http.get(apiUrl('/businesses/biz-1/agreements'), () =>
        HttpResponse.json({ success: false, message: 'Boom' }, { status: 500 })
      )
    );
    renderPage();
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});

const quote = (over: Partial<Quotation>) =>
  ({
    _id: 'q1',
    quotationNumber: 'QT/2026-27/0001',
    partyName: 'Mehta Builders',
    siteCode: 'S1',
    quoteDate: '2026-12-01T00:00:00.000Z',
    validUntil: '2026-12-31T00:00:00.000Z',
    rates: [{}, {}],
    displayStatus: 'quotation',
    ...over,
  }) as unknown as Quotation;

describe('AgreementsPage quotations tab', () => {
  const quotes = [
    quote({}),
    quote({ _id: 'q2', quotationNumber: 'QT/2026-27/0002', displayStatus: 'expired' }),
    quote({ _id: 'q3', quotationNumber: 'QT/2026-27/0003', displayStatus: 'converted' }),
  ];
  let lastStatus: string | null = null;
  let lastQuery = new URLSearchParams();

  function useQuotes() {
    lastStatus = null;
    server.use(
      http.get(apiUrl('/businesses'), () => ok([{ _id: 'biz-1', name: 'Patel Scaffold Co.' }])),
      http.get(apiUrl('/businesses/biz-1/parties'), () => ok([])),
      http.get(apiUrl('/businesses/biz-1/agreements'), () => ok([])),
      http.get(apiUrl('/businesses/biz-1/quotations'), ({ request }) => {
        lastQuery = new URL(request.url).searchParams;
        lastStatus = lastQuery.get('status');
        return pagedOk(
          quotes,
          request,
          (r, q) => !q.get('status') || r.displayStatus === q.get('status')
        );
      })
    );
  }

  it('lists quotations with status chips', async () => {
    useQuotes();
    renderPage('/?tab=quotations');
    const table = await screen.findByRole('table');
    expect(await within(table).findByText('QT/2026-27/0001')).toBeInTheDocument();
    const row = within(table).getByRole('row', { name: /QT\/2026-27\/0003/ });
    expect(within(row).getByText('Active')).toBeInTheDocument();
    expect(within(table).getByText('Expired')).toBeInTheDocument();
    const first = within(table).getByRole('row', { name: /QT\/2026-27\/0001/ });
    expect(within(first).getByText('Quotation')).toBeInTheDocument();
  });

  it('filters by the Expired chip on the server', async () => {
    useQuotes();
    const { user } = renderPage('/?tab=quotations');
    const table = await screen.findByRole('table');
    await within(table).findByText('QT/2026-27/0001');
    await user.click(screen.getByRole('radio', { name: 'Expired' }));
    await waitFor(() => expect(lastStatus).toBe('expired'));
    await waitFor(() => expect(within(table).queryByText('QT/2026-27/0001')).toBeNull());
    expect(within(table).getByText('QT/2026-27/0002')).toBeInTheDocument();
  });

  it('sorts on the server', async () => {
    useQuotes();
    const { user } = renderPage('/?tab=quotations');
    await screen.findAllByText('QT/2026-27/0001');
    expect(lastQuery.has('sortBy')).toBe(false);
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Sort' }),
      'Quotation no. low to high'
    );
    await waitFor(() => expect(lastQuery.get('sortBy')).toBe('quotationNumber'));
    expect(lastQuery.get('sortOrder')).toBe('asc');
  });

  it('switches tabs and opens a quotation', async () => {
    useQuotes();
    const { user } = renderPage();
    await user.click(await screen.findByRole('tab', { name: 'Quotations' }));
    const table = await screen.findByRole('table');
    await user.click(await within(table).findByText('QT/2026-27/0002'));
    expect(screen.getByTestId('where')).toHaveTextContent('/quotations/q2');
  });

  it('navigates to the new quotation form', async () => {
    useQuotes();
    const { user } = renderPage('/?tab=quotations');
    await user.click(await screen.findByRole('link', { name: /New quotation/ }));
    expect(screen.getByTestId('where')).toHaveTextContent('/quotations/new');
  });
});
