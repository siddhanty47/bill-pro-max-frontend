import { describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useBulkSelection, type BulkSelectionOptions } from './useBulkSelection';

type Row = { id: string; name: string; locked?: boolean };
const rows: Row[] = [
  { id: 'a', name: 'A' },
  { id: 'b', name: 'B' },
  { id: 'c', name: 'C', locked: true },
];
const base: BulkSelectionOptions<Row> = { rows, rowKey: r => r.id, resetKey: 'p1' };

const setup = (opts: Partial<BulkSelectionOptions<Row>> = {}) =>
  renderHook((props: BulkSelectionOptions<Row>) => useBulkSelection(props), {
    initialProps: { ...base, ...opts },
  });

describe('useBulkSelection', () => {
  it('starts empty and maps selected keys to rows in table order', () => {
    const { result } = setup();
    expect(result.current.selectedRows).toEqual([]);
    act(() => result.current.setSelected(new Set(['c', 'a'])));
    expect(result.current.selectedRows.map(r => r.id)).toEqual(['a', 'c']);
  });

  it('ignores selected keys that are not on this page', () => {
    const { result } = setup();
    act(() => result.current.setSelected(new Set(['a', 'zzz'])));
    expect(result.current.selectedRows.map(r => r.id)).toEqual(['a']);
    expect(result.current.selected.size).toBe(2);
  });

  it('removes keys and clears', () => {
    const { result } = setup();
    act(() => result.current.setSelected(new Set(['a', 'b', 'c'])));
    act(() => result.current.remove(['a', 'c']));
    expect([...result.current.selected]).toEqual(['b']);
    act(() => result.current.clear());
    expect(result.current.selected.size).toBe(0);
  });

  it('clears when the reset key changes, and keeps the selection otherwise', () => {
    const { result, rerender } = setup();
    act(() => result.current.setSelected(new Set(['a'])));
    rerender({ ...base });
    expect(result.current.selected.size).toBe(1);
    rerender({ ...base, resetKey: 'p2' });
    expect(result.current.selected.size).toBe(0);
  });

  it('builds the DataTable selection prop', () => {
    const label = (r: Row) => `Select ${r.name}`;
    const isSelectable = (r: Row) => !r.locked;
    const { result } = setup({ label, isSelectable });
    const prop = result.current.selectionProp;
    expect(prop.label).toBe(label);
    expect(prop.isSelectable).toBe(isSelectable);
    act(() => prop.onChange(new Set(['b'])));
    expect([...result.current.selectionProp.selected]).toEqual(['b']);
  });
});
