import { describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import {
  amountSorts,
  dateSorts,
  nameSorts,
  numberSorts,
  sortRows,
  updatedSort,
  useListSort,
} from './useListSort';

interface Row {
  id: string;
  no?: string;
  amount?: number;
}
const ids = (rows: Row[]) => rows.map(r => r.id);

describe('sortRows', () => {
  it('compares digits inside text as numbers and ignores case', () => {
    const rows = [
      { id: 'a', no: 'D-10' },
      { id: 'b', no: 'd-9' },
      { id: 'c', no: 'D-101' },
    ];
    expect(ids(sortRows(rows, r => r.no, 'asc'))).toEqual(['b', 'a', 'c']);
    expect(ids(sortRows(rows, r => r.no, 'desc'))).toEqual(['c', 'a', 'b']);
  });

  it('sorts numbers by value, negatives included', () => {
    const rows = [
      { id: 'a', amount: 20 },
      { id: 'b', amount: -5 },
      { id: 'c', amount: 100 },
    ];
    expect(ids(sortRows(rows, r => r.amount, 'asc'))).toEqual(['b', 'a', 'c']);
  });

  it('puts rows without a value last both ways, keeps ties in order and leaves the input alone', () => {
    const rows = [{ id: 'a' }, { id: 'b', no: '' }, { id: 'c', no: '1' }, { id: 'd', no: '1' }];
    expect(ids(sortRows(rows, r => r.no, 'asc'))).toEqual(['c', 'd', 'a', 'b']);
    expect(ids(sortRows(rows, r => r.no, 'desc'))).toEqual(['c', 'd', 'a', 'b']);
    expect(ids(rows)).toEqual(['a', 'b', 'c', 'd']);
  });
});

describe('useListSort', () => {
  it('starts on the own order, asking the server for nothing', () => {
    const { result } = renderHook(() =>
      useListSort([
        ...dateSorts<Row>('date', { ownOrder: true }),
        ...numberSorts<Row>('Bill no.', 'billNumber'),
        updatedSort<Row>('updatedAt'),
      ])
    );
    expect(result.current).toMatchObject({ value: 'newest', args: {}, byDate: true });
    expect(result.current.filter.options.map(o => o.label)).toEqual([
      'Newest first',
      'Oldest first',
      'Bill no. high to low',
      'Bill no. low to high',
      'Last updated',
    ]);
    act(() => result.current.filter.onChange('number-asc'));
    expect(result.current.args).toEqual({ sortBy: 'billNumber', sortOrder: 'asc' });
    expect(result.current.byDate).toBe(false);
    act(() => result.current.filter.onChange('updated'));
    expect(result.current.args).toEqual({ sortBy: 'updatedAt', sortOrder: 'desc' });
  });

  it('sorts rows held in the browser, and names the date when asked', () => {
    const rows: Row[] = [
      { id: 'a', no: 'B', amount: 1 },
      { id: 'b', no: 'A', amount: 2 },
    ];
    const { result } = renderHook(() =>
      useListSort([
        ...dateSorts<Row>(r => r.no, { ownOrder: true, label: 'Bill date' }),
        ...nameSorts<Row>('Name', r => r.no),
        ...amountSorts<Row>('Amount', r => r.amount),
      ])
    );
    expect(result.current.filter.options[0].label).toBe('Bill date, newest first');
    expect(result.current.apply(rows)).toBe(rows);
    act(() => result.current.filter.onChange('name-asc'));
    expect(ids(result.current.apply(rows))).toEqual(['b', 'a']);
    act(() => result.current.filter.onChange('amount-desc'));
    expect(ids(result.current.apply(rows))).toEqual(['b', 'a']);
    expect(result.current.args).toEqual({});
  });

  describe('column headings', () => {
    const setup = () =>
      renderHook(() =>
        useListSort<Row>(
          [
            ...dateSorts<Row>('date', { ownOrder: true }),
            ...numberSorts<Row>('Bill no.', 'billNumber'),
          ],
          { date: 'date', no: 'billNumber', status: 'status' }
        )
      );

    it('shows the own order on its column and turns it round', () => {
      const { result } = setup();
      expect(result.current.header).toMatchObject({
        columns: ['date', 'no', 'status'],
        column: 'date',
        order: 'desc',
      });
      act(() => result.current.header.onSort('date', 'asc'));
      expect(result.current).toMatchObject({
        value: 'oldest',
        args: { sortBy: 'date', sortOrder: 'asc' },
      });
      act(() => result.current.header.onSort('date', 'asc'));
      expect(result.current).toMatchObject({ value: 'newest', args: {} });
    });

    it('is the same sort as the matching option', () => {
      const { result } = setup();
      act(() => result.current.header.onSort('no', 'asc'));
      expect(result.current.filter.value).toBe('number-desc');
      act(() => result.current.filter.onChange('number-asc'));
      expect(result.current.header).toMatchObject({ column: 'no', order: 'asc' });
    });

    it('sorts by a column no option names, starting as told', () => {
      const { result } = setup();
      act(() => result.current.header.onSort('status', 'asc'));
      expect(result.current).toMatchObject({
        args: { sortBy: 'status', sortOrder: 'asc' },
        byDate: false,
      });
      expect(result.current.filter.options.at(-1)).toEqual({
        value: result.current.value,
        label: 'By column',
      });
      act(() => result.current.header.onSort('status', 'asc'));
      expect(result.current.args.sortOrder).toBe('desc');
      act(() => result.current.filter.onChange('newest'));
      expect(result.current.filter.options).toHaveLength(4);
    });
  });
});
