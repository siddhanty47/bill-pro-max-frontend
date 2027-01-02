import { beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { Route, Routes, useLocation } from 'react-router-dom';
import { DashboardPage } from '../DashboardPage';
import { PartyDetailPage } from '../PartyDetailPage';
import { actAs } from '../../test/role';
import { renderWithProviders, signedIn } from '../../test/render';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';

const B = '/businesses/biz-1';
const agreement = (id: string, siteCode: string) => ({
  agreementId: id,
  siteCode,
  status: 'active',
  rates: [],
  terms: {},
});
const party = {
  _id: 'p1',
  code: 'ACM',
  name: 'Acme',
  roles: ['client'],
  isActive: true,
  contact: { person: 'Ravi', phone: '98 765', address: 'MG Road' },
  sites: [
    { code: 'S1', address: 'Pune' },
    { code: 'S2', address: 'Thane' },
  ],
  agreements: [agreement('AG-1', 'S1'), agreement('AG-2', 'S2')],
};
const challan = (n: number, over = {}) => ({
  _id: `c${n}`,
  challanNumber: `DC-${n}`,
  type: 'delivery',
  partyId: 'p1',
  agreementId: 'AG-1',
  date: `2026-11-0${n}`,
  items: [],
  status: 'confirmed',
  ...over,
});
const page = (rows: object[], total = rows.length) =>
  HttpResponse.json({
    success: true,
    data: rows,
    pagination: { total, page: 1, pageSize: 100, totalPages: 1 },
  });

let drafts: object[] = [];
const asked: string[] = [];
beforeEach(() => {
  actAs('staff');
  drafts = [challan(3, { status: 'draft', type: 'return' })];
  asked.length = 0;
  server.events.removeAllListeners();
  server.events.on('request:start', ({ request }) => {
    asked.push(new URL(request.url).pathname);
  });
  server.use(
    http.get(apiUrl('/businesses'), () => ok([{ _id: 'biz-1', name: 'Shiv' }])),
    http.get(apiUrl(`${B}/setup`), () => ok({ steps: [], hidden: true })),
    http.get(apiUrl(`${B}/parties`), () => page([party])),
    http.get(apiUrl(`${B}/parties/p1`), () => ok(party)),
    http.get(apiUrl(`${B}/challans`), ({ request }) =>
      new URL(request.url).searchParams.get('status') === 'draft'
        ? page(drafts, drafts.length)
        : page([challan(1), challan(2, { transfer: { id: 't1' } })])
    ),
    http.get(apiUrl(`${B}/challans/items-with-party/p1`), ({ request }) =>
      ok(
        new URL(request.url).searchParams.get('agreementId') === 'AG-2'
          ? [{ itemId: 'i2', itemName: 'Plate', quantity: 4 }]
          : [
              { itemId: 'i1', itemName: 'Prop', quantity: 30 },
              { itemId: 'i2', itemName: 'Plate', quantity: 4 },
              { itemId: 'i3', itemName: 'Gone', quantity: 0 },
            ]
      )
    )
  );
});

function Where() {
  const { pathname, search } = useLocation();
  return <div data-testid="where">{pathname + search}</div>;
}
const open = (route: string) =>
  renderWithProviders(
    <>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/parties/:partyId" element={<PartyDetailPage />} />
        <Route path="*" element={null} />
      </Routes>
      <Where />
    </>,
    { preloadedState: signedIn(), route }
  );
const noMoney = () => {
  expect(screen.queryByText(/₹/)).not.toBeInTheDocument();
  expect(
    asked.filter(p => /bills|payments|outstanding|dashboard\/summary|deposits/.test(p))
  ).toEqual([]);
};

describe('Yard home', () => {
  it('starts with the jobs of the yard, then drafts and the latest challans', async () => {
    const { user } = open('/');
    const draft = await screen.findByRole('table', { name: 'Drafts to confirm' });
    expect(within(draft).getByRole('link', { name: 'DC-3' })).toBeInTheDocument();
    const latest = await screen.findByRole('table', { name: 'Latest challans' });
    expect(await within(latest).findAllByText('Acme')).toHaveLength(2);
    expect(within(latest).getByText('Transfer')).toBeInTheDocument();
    noMoney();
    await user.click(screen.getByRole('button', { name: 'Return' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/challans?new=return');
  });

  it('has no drafts card when nothing waits', async () => {
    drafts = [];
    open('/');
    await screen.findByRole('table', { name: 'Latest challans' });
    expect(screen.queryByText('Drafts to confirm')).not.toBeInTheDocument();
  });

  it('says so when the challans do not load', async () => {
    server.use(http.get(apiUrl(`${B}/challans`), () => new HttpResponse(null, { status: 500 })));
    open('/');
    expect(await screen.findByRole('button', { name: /try again|retry/i })).toBeInTheDocument();
  });
});

describe('Yard party page', () => {
  it('shows who to call, the sites and what is there, with no money', async () => {
    const { user } = open('/parties/p1');
    const items = await screen.findByRole('table', { name: 'Items at site' });
    expect(await within(items).findByText('Prop')).toBeInTheDocument();
    expect(within(items).queryByText('Gone')).not.toBeInTheDocument();
    expect(screen.getAllByText('Ravi')).not.toHaveLength(0);
    expect(screen.getAllByText('Thane')).not.toHaveLength(0);
    expect(await screen.findAllByRole('link', { name: 'DC-1' })).not.toHaveLength(0);
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    noMoney();

    await user.selectOptions(screen.getByRole('combobox', { name: 'Site' }), 'AG-2');
    await waitFor(() =>
      expect(
        within(screen.getByRole('table', { name: 'Items at site' })).queryByText('Prop')
      ).not.toBeInTheDocument()
    );
    expect(await screen.findAllByText('Plate')).not.toHaveLength(0);
  });

  it('keeps the page when the items do not load', async () => {
    server.use(
      http.get(
        apiUrl(`${B}/challans/items-with-party/p1`),
        () => new HttpResponse(null, { status: 500 })
      )
    );
    open('/parties/p1');
    expect(await screen.findByRole('button', { name: /try again|retry/i })).toBeInTheDocument();
    expect(screen.getAllByText('Thane')).not.toHaveLength(0);
  });
});
