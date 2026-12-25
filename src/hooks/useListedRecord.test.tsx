import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { partyApi } from '../api/partyApi';
import { billApi } from '../api/billApi';
import { setupStore } from '../store';
import { renderWithProviders } from '../test/render';
import type { Bill, Party } from '../types';
import { useListedRecord } from './useListedRecord';

type Row = { _id: string; name: string };

function Probe({ loaded, id, lists }: { loaded?: Row; id?: string; lists: string[] }) {
  const row = useListedRecord<Row>(loaded, id, lists);
  return <p>{row ? row.name : 'none'}</p>;
}

function storeWithLists() {
  const store = setupStore();
  store.dispatch(
    partyApi.util.upsertQueryData('getParties', 'biz-1', [
      { _id: 'p1', name: 'Mehta (list)' },
    ] as unknown as Party[])
  );
  return store;
}

describe('useListedRecord', () => {
  it("shows a loaded list's row until the record arrives, then the record", async () => {
    const store = storeWithLists();
    const { rerender } = renderWithProviders(<Probe id="p1" lists={['getParties']} />, { store });
    expect(await screen.findByText('Mehta (list)')).toBeInTheDocument();
    rerender(<Probe id="p1" lists={['getParties']} loaded={{ _id: 'p1', name: 'Mehta' }} />);
    expect(screen.getByText('Mehta')).toBeInTheDocument();
  });

  it('reads the rows of a server-paged list', async () => {
    const store = setupStore();
    await store.dispatch(
      billApi.util.upsertQueryData(
        'getBillsPage',
        { businessId: 'biz-1', page: 1, pageSize: 25 },
        {
          rows: [{ _id: 'b1', name: 'INV-1' }] as unknown as Bill[],
          total: 1,
          page: 1,
          pageSize: 25,
        }
      )
    );
    renderWithProviders(<Probe id="b1" lists={['getBillsPage']} />, { store });
    expect(screen.getByText('INV-1')).toBeInTheDocument();
  });

  it('finds nothing for another list, another id or no id', () => {
    const store = storeWithLists();
    renderWithProviders(
      <>
        <Probe id="p1" lists={['getBills']} />
        <Probe id="p2" lists={['getParties']} />
        <Probe lists={['getParties']} />
      </>,
      { store }
    );
    expect(screen.getAllByText('none')).toHaveLength(3);
  });
});
