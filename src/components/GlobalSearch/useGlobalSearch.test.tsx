import { useLayoutEffect } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { act, screen, waitFor } from '@testing-library/react';
import { http } from 'msw';
import { useGlobalSearch } from './useGlobalSearch';
import { actAs } from '../../test/role';
import { renderWithProviders, signedIn } from '../../test/render';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';

const site = { code: 'S27', address: '27 MG Road, Pune' };
const rows = [
  { t: 'party', id: 'p1', name: 'Acme 27', code: 'ACM', sites: [site] },
  {
    t: 'agreement',
    id: 'AG-27',
    partyId: 'p1',
    partyName: 'Acme 27',
    partyCode: 'ACM',
    siteCode: 'S27',
    status: 'active',
  },
];
const party = { partyId: 'p1', partyName: 'Acme 27' };
const documents = {
  bills: [{ ...party, id: 'b1', billNumber: 'INV-27', status: 'sent', totalAmount: 100 }],
  challans: [
    {
      ...party,
      id: 'c1',
      challanNumber: 'DC-27',
      date: '2026-11-01',
      type: 'delivery',
      status: 'draft',
    },
  ],
};

let search: ReturnType<typeof useGlobalSearch>;
function Probe() {
  const now = useGlobalSearch();
  useLayoutEffect(() => {
    search = now;
  });
  return (
    <ul>
      {now.results.map(r => (
        <li key={r.key}>{r.href}</li>
      ))}
    </ul>
  );
}
const found = () => screen.queryAllByRole('listitem').map(li => li.textContent);

async function searchFor(query: string) {
  renderWithProviders(<Probe />, { preloadedState: signedIn() });
  await waitFor(() => expect(search.indexing).toBe(false));
  act(() => search.setQuery(query));
}

beforeEach(() => {
  server.use(
    http.get(apiUrl('/businesses'), () => ok([{ _id: 'biz-1', name: 'Yard' }])),
    http.get(apiUrl('/businesses/biz-1/search/index'), () =>
      ok({ version: 'v1', capabilities: { entities: true, bills: true, challans: true }, rows })
    ),
    http.get(apiUrl('/businesses/biz-1/search/documents'), () => ok(documents))
  );
});

describe('useGlobalSearch', () => {
  it('finds parties, agreements, bills and challans for an owner', async () => {
    await searchFor('27');
    await waitFor(() => expect(found()).toContain('/bills/b1'));
    expect([...found()].sort()).toEqual([
      '/agreements/AG-27',
      '/bills/b1',
      '/challans/c1',
      '/parties/p1',
    ]);
  });

  it('offers a role only what it can open', async () => {
    actAs('staff');
    await searchFor('27');
    await waitFor(() => expect(found()).toContain('/challans/c1'));
    expect([...found()].sort()).toEqual(['/challans/c1', '/parties/p1']);
  });

  it('moves, picks and clears', async () => {
    await searchFor('acme');
    await waitFor(() => expect(found()).toHaveLength(2));
    const first = search.selectedKey;
    act(() => search.move(1));
    expect(search.selectedKey).not.toBe(first);
    act(() => search.select(first!));
    expect(search.selected?.key).toBe(first);
    act(() => search.reset());
    expect(found()).toEqual([]);
  });
});
