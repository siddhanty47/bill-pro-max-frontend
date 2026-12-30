/**
 * @fileoverview Sorting of a list: the "Sort" control and the clickable column headings.
 * @description A list names its sorts once, its own order first, and what each column sorts by.
 * Both controls set the same sort, so they always agree. Lists held in the browser sort their
 * rows with `apply`; server-paged lists send `args` (`sortBy`, `sortOrder`) with the page request.
 */
import { useState } from 'react';
import type { DataTableSort, ListChoiceFilter } from '../components/ui';

type SortValue = string | number | null | undefined;

export interface SortArgs {
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

/** The server's field name, or how to read the value from a row */
export type SortBy<T> = string | ((row: T) => SortValue);

export interface ListSortOption<T> {
  value: string;
  label: string;
  /** The server's field name, or how to read the value from a row */
  by?: SortBy<T>;
  order?: 'asc' | 'desc';
  /** The rows already come in this order: nothing to send or sort */
  ownOrder?: boolean;
  /** Rows are in date order, so phones may put them under day headings */
  byDate?: boolean;
}

/**
 * Newest and oldest first.
 * @param options.ownOrder - The list already comes newest first, so newest asks for nothing
 * @param options.label - Which date, when the list has more than one ("Bill date")
 */
export function dateSorts<T>(
  by: SortBy<T>,
  { ownOrder = false, label }: { ownOrder?: boolean; label?: string } = {}
): ListSortOption<T>[] {
  const name = (text: string) =>
    label ? `${label}, ${text}` : `${text[0].toUpperCase()}${text.slice(1)}`;
  return [
    {
      value: 'newest',
      label: name('newest first'),
      by,
      ownOrder,
      order: 'desc',
      byDate: true,
    },
    { value: 'oldest', label: name('oldest first'), by, order: 'asc', byDate: true },
  ];
}

/** A document number or code, e.g. "Challan no. high to low" */
export function numberSorts<T>(label: string, by: SortBy<T>): ListSortOption<T>[] {
  return [
    { value: 'number-desc', label: `${label} high to low`, by, order: 'desc' },
    { value: 'number-asc', label: `${label} low to high`, by, order: 'asc' },
  ];
}

/** @param options.ownOrder - The list already comes from A to Z */
export function nameSorts<T>(
  label: string,
  by: SortBy<T>,
  { ownOrder = false }: { ownOrder?: boolean } = {}
): ListSortOption<T>[] {
  return [
    { value: 'name-asc', label: `${label} A to Z`, by, order: 'asc', ownOrder },
    { value: 'name-desc', label: `${label} Z to A`, by, order: 'desc' },
  ];
}

export function amountSorts<T>(label: string, by: SortBy<T>): ListSortOption<T>[] {
  return [
    { value: 'amount-desc', label: `${label} high to low`, by, order: 'desc' },
    { value: 'amount-asc', label: `${label} low to high`, by, order: 'asc' },
  ];
}

export function updatedSort<T>(by: SortBy<T>): ListSortOption<T> {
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
  /** `DataTable sort`: which headings sort, and the one in use */
  header: DataTableSort;
  apply: (rows: T[]) => T[];
}

/** A sort picked on a heading that no option names; kept apart from option values by the colon */
const headingValue = (column: string, order: 'asc' | 'desc') => `${column}:${order}`;

/**
 * @param options - The list's sorts, its own order first
 * @param columns - Column key → what its heading sorts by. Use the same field name or function as
 *   the matching option, so the heading and the option are one sort.
 */
export function useListSort<T>(
  options: ListSortOption<T>[],
  columns: Record<string, SortBy<T>> = {}
): ListSort<T> {
  const [value, setValue] = useState(options[0].value);
  const headings: ListSortOption<T>[] = Object.keys(columns).flatMap(column =>
    (['asc', 'desc'] as const).map(order => ({
      value: headingValue(column, order),
      label: 'By column',
      by: columns[column],
      order,
    }))
  );
  const picked = options.find(o => o.value === value);
  const sort = picked ?? headings.find(o => o.value === value) ?? options[0];
  const { by, order = 'desc', ownOrder = false, byDate = false } = sort;
  const column = by && Object.keys(columns).find(key => columns[key] === by);

  /** First press: the way the Sort list starts, else `first`; pressed again: the other way round */
  const sortByColumn = (key: string, first: 'asc' | 'desc') => {
    const named = options.filter(o => o.by === columns[key]);
    const start = named[0] ? (named[0].order ?? 'desc') : first;
    const next = key !== column ? start : order === 'asc' ? 'desc' : 'asc';
    const match = named.find(o => (o.order ?? 'desc') === next);
    setValue(match?.value ?? headingValue(key, next));
  };

  return {
    value: sort.value,
    args: typeof by === 'string' && !ownOrder ? { sortBy: by, sortOrder: order } : {},
    byDate,
    filter: {
      id: 'sort',
      label: 'Sort',
      value: sort.value,
      onChange: setValue,
      options: (picked || sort === options[0] ? options : [...options, sort]).map(o => ({
        value: o.value,
        label: o.label,
      })),
    },
    header: {
      columns: Object.keys(columns),
      column: column || undefined,
      order,
      onSort: sortByColumn,
    },
    apply: rows => (typeof by === 'function' && !ownOrder ? sortRows(rows, by, order) : rows),
  };
}
