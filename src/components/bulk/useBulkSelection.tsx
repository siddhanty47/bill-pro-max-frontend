/**
 * @fileoverview Row selection for a list page's bulk actions: the selected keys, the rows
 * they match on this page and the kit `DataTable selection` prop (on phones the table shows
 * Select / Select all / Done above its list).
 */
import { useState, type Dispatch, type SetStateAction } from 'react';
import type { DataTableSelection } from '../ui';

export type BulkSelectionOptions<T> = {
  /** The rows the table shows (this page). */
  rows: T[];
  rowKey: (row: T) => string;
  /** Changes on page, filter, search or business change; a change clears the selection. */
  resetKey: string;
  /** The row checkbox's accessible name, e.g. `b => \`Select ${b.billNumber}\``. */
  label?: (row: T) => string;
  /** Rows that can't be selected get no checkbox (default: every row). */
  isSelectable?: (row: T) => boolean;
};

export type BulkSelection<T> = {
  selected: ReadonlySet<string>;
  setSelected: Dispatch<SetStateAction<Set<string>>>;
  /** Selected rows among `rows`, in table order. */
  selectedRows: T[];
  clear: () => void;
  /** Drops these keys (e.g. the rows a bulk run succeeded on). */
  remove: (keys: string[]) => void;
  /** Pass as `DataTable selection`. */
  selectionProp: DataTableSelection<T>;
};

export function useBulkSelection<T>({
  rows,
  rowKey,
  resetKey,
  label,
  isSelectable,
}: BulkSelectionOptions<T>): BulkSelection<T> {
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [lastResetKey, setLastResetKey] = useState(resetKey);
  if (resetKey !== lastResetKey) {
    setLastResetKey(resetKey);
    setSelected(new Set());
  }

  const selectedRows = rows.filter(row => selected.has(rowKey(row)));

  const clear = () => setSelected(new Set());
  const remove = (keys: string[]) =>
    setSelected(prev => {
      const next = new Set(prev);
      keys.forEach(k => next.delete(k));
      return next;
    });

  return {
    selected,
    setSelected,
    selectedRows,
    clear,
    remove,
    selectionProp: { selected, onChange: setSelected, label, isSelectable },
  };
}
