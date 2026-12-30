/**
 * @fileoverview The "Sort" control of a list, the same names and rules on every list.
 * @description A list names its sorts once, its own order first. The hook keeps the picked one
 * and returns the `ListToolbar` filter for it. Lists held in the browser sort their rows with
 * `apply`; server-paged lists send `args` (`sortBy`, `sortOrder`) with the page request.
 */
import { useState } from 'react';
import type { ListChoiceFilter } from '../components/ui';

type SortValue = string | number | null | undefined;

export interface SortArgs {
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface ListSortOption<T> {
  value: string;
  label: string;
  /** The server's field name, or how to read the value from a row; absent = the list's own order */
  by?: string | ((row: T) => SortValue);
  order?: 'asc' | 'desc';
  /** Rows are in date order, so phones may put them under day headings */
  byDate?: boolean;
}

type By<T> = ListSortOption<T>['by'];

/**
 * Newest and oldest first.
 * @param options.ownOrder - The list already comes newest first, so newest asks for nothing
 * @param options.label - Which date, when the list has more than one ("Bill date")
 */
export function dateSorts<T>(
  by: By<T>,
  { ownOrder = false, label }: { ownOrder?: boolean; label?: string } = {}
): ListSortOption<T>[] {
  const name = (text: string) =>
    label ? `${label}, ${text}` : `${text[0].toUpperCase()}${text.slice(1)}`;
  return [
    {
      value: 'newest',
      label: name('newest first'),
      by: ownOrder ? undefined : by,
      order: 'desc',
      byDate: true,
    },
    { value: 'oldest', label: name('oldest first'), by, order: 'asc', byDate: true },
  ];
}

/** A document number or code, e.g. "Challan no. high to low" */
export function numberSorts<T>(label: string, by: By<T>): ListSortOption<T>[] {
  return [
    { value: 'number-desc', label: `${label} high to low`, by, order: 'desc' },
    { value: 'number-asc', label: `${label} low to high`, by, order: 'asc' },
  ];
}

export function nameSorts<T>(label: string, by: By<T>): ListSortOption<T>[] {
  return [
    { value: 'name-asc', label: `${label} A to Z`, by, order: 'asc' },
    { value: 'name-desc', label: `${label} Z to A`, by, order: 'desc' },
  ];
}

export function amountSorts<T>(label: string, by: By<T>): ListSortOption<T>[] {
  return [
    { value: 'amount-desc', label: `${label} high to low`, by, order: 'desc' },
    { value: 'amount-asc', label: `${label} low to high`, by, order: 'asc' },
  ];
}

export function updatedSort<T>(by: By<T>): ListSortOption<T> {
  return { value: 'updated', label: 'Last updated', by, order: 'desc' };
}

/** Digits inside text compare as numbers, so "D-9" comes before "D-10" (as on the server) */
const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

const isMissing = (v: SortValue): v is null | undefined | '' =>
  v === null || v === undefined || v === '';

/** A sorted copy; rows without a value come last either way, equal ones keep their order. */
export function sortRows<T>(rows: T[], by: (row: T) => SortValue, order: 'asc' | 'desc'): T[] {
  const sign = order === 'asc' ? 1 : -1;
  return rows
    .map(row => ({ row, key: by(row) }))
    .sort((a, b) => {
      if (isMissing(a.key) || isMissing(b.key)) {
        return Number(isMissing(a.key)) - Number(isMissing(b.key));
      }
      return typeof a.key === 'number' && typeof b.key === 'number'
        ? sign * (a.key - b.key)
        : sign * collator.compare(String(a.key), String(b.key));
    })
    .map(({ row }) => row);
}

export interface ListSort<T> {
  /** The picked sort; part of the list's filters key, so a new sort starts at page 1 */
  value: string;
  /** For the server; empty for the list's own order */
  args: SortArgs;
  byDate: boolean;
  /** Last in `ListToolbar filters` */
  filter: ListChoiceFilter;
  apply: (rows: T[]) => T[];
}

/** @param options - The list's sorts, its own order first */
export function useListSort<T>(options: ListSortOption<T>[]): ListSort<T> {
  const [value, setValue] = useState(options[0].value);
  const { by, order = 'desc', byDate = false } = options.find(o => o.value === value) ?? options[0];
  return {
    value,
    args: typeof by === 'string' ? { sortBy: by, sortOrder: order } : {},
    byDate,
    filter: {
      id: 'sort',
      label: 'Sort',
      value,
      onChange: setValue,
      options: options.map(o => ({ value: o.value, label: o.label })),
    },
    apply: rows => (typeof by === 'function' ? sortRows(rows, by, order) : rows),
  };
}
