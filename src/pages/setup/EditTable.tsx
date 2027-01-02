/** @file Items or parties as a table to change in place. Rows with a question come first. */
import { memo, useMemo, useState, type ReactNode } from 'react';
import { Button, IconButton } from '../../components/ui';
import type { ImportField, ImportKind } from '../../types';
import { agree, dismiss, emptied, grouped, hasRent, toCheck, unreadable, withCell } from './lists';
import type { ListRow } from './talkState';
import styles from './EditTable.module.css';

type Column = { field: ImportField; label: string; number?: boolean; empty: string };

const COLUMNS: Record<ImportKind, Column[]> = {
  items: [
    { field: 'name', label: 'Item', empty: 'Name' },
    { field: 'quantity', label: 'Pieces', number: true, empty: '0' },
    { field: 'rate', label: 'Rent a day', number: true, empty: 'No rent' },
  ],
  parties: [
    { field: 'name', label: 'Party', empty: 'Name' },
    { field: 'site', label: 'Site', empty: 'Site' },
    { field: 'balance', label: 'Owes you ₹', number: true, empty: '0' },
  ],
};

export type Change = (change: (rows: ListRow[]) => ListRow[]) => void;
type Filter = 'all' | 'check' | 'rent';

type RowProps = { kind: ImportKind; row: ListRow; change: Change };

const Row = memo(function Row({ kind, row, change }: RowProps) {
  const [ask] = row.asks;
  const name = row.row.name || 'this row';
  return (
    <li className={styles.row} data-lit={row.lit || undefined}>
      <div className={styles.cells}>
        {COLUMNS[kind].map(({ field, label, number, empty }) => (
          <Cell
            key={field}
            label={`${label} of ${name}`}
            // Older files name the place "address"
            value={row.row[field] ?? (field === 'site' ? row.row.address : undefined) ?? ''}
            number={number}
            placeholder={empty}
            wrong={ask?.field === field}
            empty={field === 'rate' && !hasRent(row)}
            onChange={value =>
              change(rows => rows.map(r => (r.id === row.id ? withCell(r, field, value) : r)))
            }
          />
        ))}
        <IconButton
          icon="close"
          size="sm"
          label={`Remove ${name}`}
          onClick={() => change(rows => rows.filter(r => r.id !== row.id))}
        />
      </div>
      {(row.error || ask) && (
        <div className={styles.fix}>
          <span>{row.error ?? ask.text}</span>
          {ask && (ask.same || ask.use !== undefined) && (
            <Button size="sm" onClick={() => change(rows => agree(rows, row.id))}>
              {ask.same ? 'Same, join them' : `Use ${grouped(ask.use)}`}
            </Button>
          )}
          {unreadable(row) ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => change(rows => rows.map(r => (r.id === row.id ? emptied(r) : r)))}
            >
              Leave it empty
            </Button>
          ) : (
            ask && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => change(rows => dismiss(rows, row.id))}
              >
                {ask.same ? 'Keep both' : 'It is right'}
              </Button>
            )
          )}
        </div>
      )}
    </li>
  );
});

type CellProps = {
  label: string;
  value: string;
  number?: boolean;
  placeholder: string;
  wrong: boolean;
  empty: boolean;
  onChange: (value: string) => void;
};

/** Numbers show commas until they are changed */
function Cell({ label, value, number, placeholder, wrong, empty, onChange }: CellProps) {
  const [typing, setTyping] = useState(false);
  return (
    <input
      className={styles.cell}
      aria-label={label}
      aria-invalid={wrong || undefined}
      value={number && !typing ? grouped(value) : value}
      placeholder={placeholder}
      inputMode={number ? 'decimal' : undefined}
      autoComplete="off"
      maxLength={300}
      data-number={number || undefined}
      data-wrong={wrong || undefined}
      data-empty={empty || undefined}
      onFocus={() => setTyping(true)}
      onBlur={() => setTyping(false)}
      onChange={e => onChange(e.target.value)}
    />
  );
}

type EditTableProps = { kind: ImportKind; rows: ListRow[]; change: Change; adds: ReactNode };

export function EditTable({ kind, rows, change, adds }: EditTableProps) {
  const [filter, setFilter] = useState<Filter>('all');
  const check = rows.filter(toCheck).length;
  const noRent = kind === 'items' ? rows.filter(r => !hasRent(r)).length : 0;
  const now = (filter === 'check' && !check) || (filter === 'rent' && !noRent) ? 'all' : filter;
  // The order is made once per set of rows: an answered row stays where it is
  const [first] = useState(() => new Set(rows.filter(toCheck).map(r => r.id)));
  // Rows shown by "No rent" stay while a rent is typed
  const [kept, setKept] = useState<Set<string>>();
  const shown = useMemo(() => {
    if (now === 'check') return rows.filter(toCheck);
    if (now === 'rent') return rows.filter(r => kept?.has(r.id));
    const rank = (r: ListRow) => (r.error ? 0 : first.has(r.id) ? 1 : 2);
    return [0, 1, 2].flatMap(n => rows.filter(r => rank(r) === n));
  }, [rows, now, first, kept]);

  const pick = (next: Filter) => {
    setFilter(next);
    if (next === 'rent') setKept(new Set(rows.filter(r => !hasRent(r)).map(r => r.id)));
  };
  const chips: [Filter, string, number][] = [
    ['all', 'All', rows.length],
    ['check', 'To check', check],
    ['rent', 'No rent', noRent],
  ];

  return (
    <>
      <div className={styles.tools}>
        {chips
          .filter(([id, , n]) => id === 'all' || n > 0)
          .map(([id, label, n]) => (
            <button
              key={id}
              type="button"
              className={styles.chip}
              aria-pressed={now === id}
              data-wrong={id === 'all' ? undefined : ''}
              onClick={() => pick(id)}
            >
              {label} {n}
            </button>
          ))}
        <span className={styles.adds}>{adds}</span>
      </div>
      <div
        className={styles.table}
        data-kind={kind}
        tabIndex={0}
        role="region"
        aria-label={kind === 'items' ? 'Inventory' : 'Parties'}
      >
        <div className={styles.head} aria-hidden="true">
          {COLUMNS[kind].map(c => (
            <span key={c.field} data-number={c.number || undefined}>
              {c.label}
            </span>
          ))}
          <span />
        </div>
        <ul className={styles.rows}>
          {shown.map(r => (
            <Row key={r.id} kind={kind} row={r} change={change} />
          ))}
        </ul>
      </div>
    </>
  );
}
