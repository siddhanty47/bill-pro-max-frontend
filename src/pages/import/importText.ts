/** Words and small rules of the import screens. Limits match the backend (`services/import/types.ts`). */
import type { CheckedRow, ImportField, ImportKind, ImportRow, ImportTable } from '../../types';

export const MAX_FILE_MB = 5;
/** Pages of a PDF read at once */
export const MAX_PAGES = 5;

type KindText = {
  title: string;
  one: string;
  many: string;
  /** What a good file has, on the first screen */
  columns: string;
  fields: { id: ImportField; label: string }[];
};

export const KINDS: Record<ImportKind, KindText> = {
  parties: {
    title: 'Import parties',
    one: 'party',
    many: 'parties',
    columns: 'Name, phone, GST number, site address and what they owe. Only the name is needed.',
    fields: [
      { id: 'name', label: 'Party name' },
      { id: 'phone', label: 'Phone' },
      { id: 'person', label: 'Contact person' },
      { id: 'gst', label: 'GST number' },
      { id: 'email', label: 'Email' },
      { id: 'address', label: 'Office address' },
      { id: 'site', label: 'Site address' },
      { id: 'balance', label: 'Balance they owe' },
      { id: 'debit', label: 'Debit (they owe)' },
      { id: 'credit', label: 'Credit (paid ahead)' },
    ],
  },
  items: {
    title: 'Import items',
    one: 'item',
    many: 'items',
    columns: 'Name, how many you own, and the rate. Only the name is needed.',
    fields: [
      { id: 'name', label: 'Item name' },
      { id: 'size', label: 'Size (added to the name)' },
      { id: 'quantity', label: 'Pieces you own (yard and sites)' },
      { id: 'rate', label: 'Rent rate' },
      { id: 'code', label: 'Code' },
      { id: 'category', label: 'Category' },
      { id: 'unit', label: 'Unit' },
      { id: 'damageRate', label: 'Charge if damaged' },
      { id: 'costPrice', label: 'Charge if lost' },
      { id: 'hsn', label: 'HSN code' },
    ],
  },
};

export const fieldLabel = (kind: ImportKind, field: ImportField): string =>
  KINDS[kind].fields.find(f => f.id === field)?.label ?? field;

export const countOf = (kind: ImportKind, n: number): string =>
  `${n.toLocaleString('en-IN')} ${n === 1 ? KINDS[kind].one : KINDS[kind].many}`;

/** "B: Mobile (98765…)": the column's letter, its heading and what is in it */
export function columnLabel(table: ImportTable, i: number): string {
  const { header, samples } = table.columns[i];
  const letter = (i >= 26 ? String.fromCharCode(64 + Math.floor(i / 26)) : '') + String.fromCharCode(65 + (i % 26)); // prettier-ignore
  const sample = samples[0] && samples[0] !== header ? samples[0].slice(0, 24) : '';
  return [`${letter}: ${header || 'No heading'}`, sample && `(${sample})`]
    .filter(Boolean)
    .join(' ');
}

/** The rows by field, without empty cells */
export function toRows(table: ImportTable, match: ImportTable['match']): ImportRow[] {
  const picked = Object.entries(match).filter(([, i]) => i !== undefined) as [
    ImportField,
    number,
  ][];
  return table.rows.map(
    cells =>
      Object.fromEntries(
        picked.filter(([, i]) => cells[i]).map(([field, i]) => [field, cells[i]])
      ) as ImportRow
  );
}

export type RowGroup = 'fix' | 'look' | 'add' | 'out';

/** `fix`: an error to correct. `look`: added, with a note. `out`: left out on purpose */
export function groupOf(row: CheckedRow): RowGroup {
  if (row.problems.some(p => p.level === 'error')) return 'fix';
  if (row.action === 'skip') return 'out';
  return row.problems.length > 0 ? 'look' : 'add';
}
