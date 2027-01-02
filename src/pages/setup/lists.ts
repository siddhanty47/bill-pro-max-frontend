/** Rules of the two lists (items, parties) on the setup screens. No React here. */
import type { ImportKind, ImportRow, SetupEdit, SetupList, StarterGroup } from '../../types';
import type { ListRow } from './talkState';

export const newId = (): string => crypto.randomUUID();

export const fromFiles = (list: SetupList): ListRow[] =>
  list.rows.map(({ row, asks }) => ({ id: newId(), row, asks }));

const nameKey = (name = '') => name.toLowerCase().replace(/[^a-z0-9]/g, '');

/** More papers were read: what is new joins the rows, which may have been changed by hand */
export function withMore(rows: ListRow[], list: SetupList): ListRow[] {
  const key = ({ row }: Pick<ListRow, 'row'>) =>
    `${nameKey(row.name)}|${nameKey(row.site ?? row.address)}`;
  const have = new Set(rows.map(key));
  return [...rows, ...fromFiles(list).filter(r => !have.has(key(r)))];
}

export const emptyRow = (): ListRow => ({ id: newId(), row: {}, asks: [] });

export const filled = (rows: ListRow[]): ListRow[] =>
  rows.filter(r => Object.values(r.row).some(v => v?.trim()));

export const hasRent = (r: ListRow): boolean => Number(r.row.rate) > 0;
export const toCheck = (r: ListRow): boolean => r.asks.length > 0 || !!r.error;

/** "4,94,050" for 494050; anything that is not a number stays as written */
export const grouped = (value: string | undefined): string => {
  if (!value?.trim()) return value ?? '';
  const n = Number(value);
  return Number.isNaN(n) ? value : n.toLocaleString('en-IN', { maximumFractionDigits: 4 });
};

export const plain = (value: string): string => value.replace(/[₹,\s]/g, '');

const MONEY = new Set(['quantity', 'rate', 'balance']);

const isWords = (field: string, value?: string) =>
  MONEY.has(field) && !!value?.trim() && Number.isNaN(Number(plain(value)));

/** "abt 20000" or "?" where a number belongs: it cannot be saved like that */
export const unreadable = (r: ListRow): boolean =>
  Object.entries(r.row).some(([field, value]) => isWords(field, value));

export const emptied = (r: ListRow): ListRow => ({
  ...r,
  row: Object.fromEntries(Object.entries(r.row).filter(([field, value]) => !isWords(field, value))),
  asks: r.asks.filter(a => !isWords(a.field, r.row[a.field])),
  error: undefined,
});

/** A typed cell: its question is answered by it */
export const withCell = (r: ListRow, field: keyof ImportRow, value: string): ListRow => ({
  ...r,
  row: { ...r.row, [field]: MONEY.has(field) ? plain(value) : value },
  asks: r.asks.filter(a => a.field !== field),
  error: undefined,
});

/** Yes to a question: take its value, or join the row with the one it looks like */
export function agree(rows: ListRow[], id: string): ListRow[] {
  const row = rows.find(r => r.id === id);
  const [ask] = row?.asks ?? [];
  if (!row || !ask) return rows;
  if (!ask.same) {
    return rows.map(r => (r.id === id ? withCell(r, ask.field, ask.use ?? '') : r));
  }
  const other = rows.find(r => r.id !== id && r.row.name === ask.same);
  if (!other) return dismiss(rows, id);
  const { site, address, balance, ...rest } = row.row;
  const place = site || address;
  const same = place && place !== (other.row.site || other.row.address);
  // Two sites are two rows of one party; the other file's amount is not added to it
  const joined: ListRow = { ...other, row: { ...rest, ...other.row } };
  joined.row.name = other.row.name;
  if (!joined.row.balance && balance) joined.row.balance = balance;
  const moved: ListRow[] =
    same && (other.row.site || other.row.address)
      ? [{ id, row: { name: other.row.name, site: place }, asks: [] }]
      : [];
  if (same && !moved.length) joined.row.site = place;
  return rows.flatMap(r => (r.id === id ? moved : r.id === other.id ? [joined] : [r]));
}

/** No to a question: leave the row as it is */
export const dismiss = (rows: ListRow[], id: string): ListRow[] =>
  rows.map(r => (r.id === id ? { ...r, asks: r.asks.slice(1) } : r));

export const withReadyList = (rows: ListRow[], group: StarterGroup): ListRow[] => {
  const have = new Set(rows.map(r => nameKey(r.row.name)));
  const added = group.items
    .filter(i => !have.has(nameKey(i.name)))
    .map(({ name, code, category, unit }) => ({
      id: newId(),
      row: { name, code, category, unit },
      asks: [],
      list: group.id,
    }));
  return [...rows, ...added];
};

export const withoutReadyList = (rows: ListRow[], group: string): ListRow[] =>
  rows.filter(r => r.list !== group);

/** What "tell me" is shown: the cells on the screen */
export const sayRows = (kind: ImportKind, rows: ListRow[]): string[][] =>
  rows
    .slice(0, 500)
    .map(({ row }) =>
      kind === 'items'
        ? [row.name ?? '', row.quantity ?? '', row.rate ?? '']
        : [row.name ?? '', row.site ?? row.address ?? '', row.balance ?? '']
    );

/** The changes it answered, on the same rows it was shown */
export function applyEdits(rows: ListRow[], edits: SetupEdit[]): ListRow[] {
  let out: (ListRow | undefined)[] = [...rows];
  const added: ListRow[] = [];
  for (const edit of edits) {
    if (edit.do === 'add') {
      added.push({ id: newId(), row: { ...edit.values }, asks: [], lit: true });
    } else if (edit.do === 'remove') {
      out = out.map((r, i) => (edit.rows.includes(i) ? undefined : r));
    } else {
      const field = edit.field as keyof ImportRow;
      out = out.map((r, i) =>
        r && edit.rows.includes(i) ? { ...withCell(r, field, edit.value), lit: true } : r
      );
    }
  }
  return [...added, ...out.filter(r => r !== undefined)];
}
