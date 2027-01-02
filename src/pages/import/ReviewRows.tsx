import { useEffect, useMemo, useRef, useState } from 'react';
import { getErrorMessage } from '../../api/baseApi';
import { useAddImportMutation, useCheckImportMutation } from '../../api/importApi';
import {
  Button,
  Card,
  DateInput,
  Field,
  Input,
  Notice,
  SegmentedControl,
  Spinner,
  SummaryStrip,
  type SummaryItem,
} from '../../components/ui';
import type {
  CheckedRow,
  ImportCheck,
  ImportField,
  ImportKind,
  ImportResult,
  ImportRow,
  ImportTable,
} from '../../types';
import { formatMoney } from '../../utils/format';
import { todayKey } from '../../utils/istDay';
import { countOf, fieldLabel, groupOf, KINDS, toRows, type RowGroup } from './importText';
import type { Columns } from './MatchColumns';
import styles from './Import.module.css';

/** More rows than anyone reads; the counts say how many there are */
const SHOWN = 100;
const GROUPS: { id: RowGroup; label: string }[] = [
  { id: 'fix', label: 'To fix' },
  { id: 'look', label: 'To look at' },
  { id: 'add', label: 'Fine' },
  { id: 'out', label: 'Left out' },
];

/** Step 3: what will be added, problems first, with totals to compare with the file */
export function ReviewRows({
  businessId,
  kind,
  table,
  columns,
  onBack,
  onAdded,
}: {
  businessId: string;
  kind: ImportKind;
  table: ImportTable;
  columns: Columns;
  onBack: () => void;
  onAdded: (result: ImportResult) => void;
}) {
  const [rows, setRows] = useState(() => toRows(table, columns.match));
  const [check, { isLoading: checking }] = useCheckImportMutation();
  const [add, { isLoading: adding }] = useAddImportMutation();
  const [checked, setChecked] = useState<ImportCheck>();
  const [error, setError] = useState<string>();
  const [group, setGroup] = useState<RowGroup>();
  /** The row open for Edit */
  const [editing, setEditing] = useState<number>();
  const [balanceDate, setBalanceDate] = useState(() => todayKey());
  // One id for these rows: a second tap, or a retry after a lost answer, adds nothing twice
  const requestId = useRef<string>(undefined);

  useEffect(() => {
    let current = true;
    requestId.current = crypto.randomUUID();
    check({ businessId, kind, input: { rows, ratePer: columns.ratePer } })
      .unwrap()
      .then(answer => {
        if (!current) return;
        setChecked(answer);
        setError(undefined);
      })
      .catch(err => current && setError(getErrorMessage(err)));
    return () => {
      current = false;
    };
  }, [businessId, kind, rows, columns.ratePer, check]);

  const groups = useMemo(() => {
    const by: Record<RowGroup, CheckedRow[]> = { fix: [], look: [], add: [], out: [] };
    for (const row of checked?.rows ?? []) by[groupOf(row)].push(row);
    return by;
  }, [checked]);

  if (!checked) {
    return error ? (
      <>
        <Notice tone="danger">{error}</Notice>
        <div className={styles.buttons}>
          <Button size="lg" onClick={onBack}>
            Back to columns
          </Button>
        </div>
      </>
    ) : (
      <Spinner message="Checking the rows…" />
    );
  }

  const { totals } = checked;
  const filled = GROUPS.filter(g => groups[g.id].length > 0);
  // The last row of a group fixed: go to the next group rather than show an empty one
  const open = filled.find(g => g.id === group)?.id ?? filled[0]?.id;
  const shown = open ? groups[open] : [];
  const hasBalance = ['balance', 'debit', 'credit'].some(
    f => columns.match[f as ImportField] !== undefined
  );

  const setCell = (row: number, field: ImportField, text: string) =>
    setRows(all => all.map((r, i) => (i === row ? { ...r, [field]: text.trim() } : r)));

  const editRow = (row: number, cells: ImportRow) => {
    setRows(all => all.map((r, i) => (i === row ? cells : r)));
    setEditing(undefined);
  };
  /** The rows after it move up, in the answer on screen too, until the new one arrives */
  const leaveOut = (row: number) => {
    if (rows.length === 1) return onBack();
    setRows(all => all.filter((_, i) => i !== row));
    setChecked(
      c =>
        c && {
          ...c,
          rows: c.rows
            .filter(r => r.row !== row)
            .map(r => (r.row > row ? { ...r, row: r.row - 1 } : r)),
        }
    );
    setEditing(undefined);
  };
  const fields = KINDS[kind].fields.filter(f => columns.match[f.id] !== undefined);
  /** "Mobile 98765 · Due 1200": the other cells under the headings of the file */
  const valuesOf = (cells: ImportRow) =>
    fields
      .filter(f => f.id !== 'name' && cells[f.id])
      .map(f => `${table.columns[columns.match[f.id]!].header} ${cells[f.id]}`.trim())
      .join(' · ');

  const save = async () => {
    setError(undefined);
    try {
      onAdded(
        await add({
          businessId,
          kind,
          input: {
            rows,
            ratePer: columns.ratePer,
            requestId: requestId.current!,
            fileName: table.fileName,
            ...(hasBalance && { balanceDate }),
          },
        }).unwrap()
      );
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const facts: SummaryItem[] = [
    { label: 'Will be added', value: countOf(kind, totals.records), lead: true },
  ];
  if (totals.sites !== undefined) facts.push({ label: 'Sites', value: String(totals.sites), mono: true }); // prettier-ignore
  if (hasBalance) {
    facts.push({ label: 'They owe you', value: formatMoney(totals.owed ?? 0), mono: true });
    facts.push({ label: 'Paid ahead', value: formatMoney(totals.advance ?? 0), mono: true });
  }
  if (totals.quantity !== undefined) {
    facts.push({ label: 'Pieces', value: totals.quantity.toLocaleString('en-IN'), mono: true });
  }

  return (
    <>
      <SummaryStrip items={facts} aria-label="What will be added" />
      <p className={styles.muted}>
        {kind === 'parties' && hasBalance
          ? 'Compare these with the total in your file before you add.'
          : 'Compare this with your file before you add.'}
      </p>
      {table.readByAi && (
        <Notice tone="warning" title="Read by AI">
          Names and numbers can be misread. Compare each row with the page.
        </Notice>
      )}
      {hasBalance && (
        <div className={styles.date}>
          <Field label="Balances are as of">
            <DateInput value={balanceDate} max={todayKey()} onChange={setBalanceDate} />
          </Field>
        </div>
      )}
      {filled.length > 1 && (
        <SegmentedControl
          label="Rows"
          options={filled.map(g => ({ value: g.id, label: `${g.label} (${groups[g.id].length})` }))}
          value={open ?? 'add'}
          onChange={setGroup}
        />
      )}
      <Card padded={false}>
        <ul className={styles.list} aria-label={GROUPS.find(g => g.id === open)?.label}>
          {shown.slice(0, SHOWN).map(r => (
            <li key={r.row} className={styles.row}>
              <span className={styles.rowText}>
                <span className={styles.rowTitle}>{r.label || 'No name'}</span>
                <span className={styles.muted}>{valuesOf(rows[r.row])}</span>
                {r.problems.map((p, i) => (
                  <span key={i} className={p.level === 'error' ? styles.error : styles.muted}>
                    {p.text}
                  </span>
                ))}
                {r.action === 'join' && (
                  <span className={styles.muted}>Added to the party in an earlier row</span>
                )}
              </span>
              {r.problems
                .filter(p => p.level === 'error' && p.field)
                .slice(0, 1)
                .map(p => (
                  <FixCell
                    key={p.field}
                    label={`${fieldLabel(kind, p.field!)}, row ${r.row + 1}`}
                    value={rows[r.row][p.field!] ?? ''}
                    onSave={text => setCell(r.row, p.field!, text)}
                  />
                ))}
              {editing === r.row ? (
                <EditRow
                  fields={fields}
                  cells={rows[r.row]}
                  onSave={cells => editRow(r.row, cells)}
                  onLeaveOut={() => leaveOut(r.row)}
                />
              ) : (
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Edit ${r.label || `row ${r.row + 1}`}`}
                  onClick={() => setEditing(r.row)}
                >
                  Edit
                </Button>
              )}
            </li>
          ))}
        </ul>
        {shown.length > SHOWN && (
          <p className={styles.more}>and {(shown.length - SHOWN).toLocaleString('en-IN')} more</p>
        )}
      </Card>
      {groups.fix.length > 0 && (
        <p className={styles.muted}>
          Rows still to fix are left out. You can add those {KINDS[kind].many} by hand later.
        </p>
      )}
      {error && <Notice tone="danger">{error}</Notice>}
      <div className={styles.buttons}>
        <Button
          variant="primary"
          size="lg"
          loading={adding}
          disabled={totals.records === 0 || checking || (hasBalance && !balanceDate)}
          onClick={() => void save()}
        >
          {totals.records === 0 ? 'Nothing new to add' : `Add ${countOf(kind, totals.records)}`}
        </Button>
        <Button size="lg" variant="ghost" disabled={adding} onClick={onBack}>
          Back to columns
        </Button>
      </div>
    </>
  );
}

/** One wrong cell, corrected in place: saved on Enter or when leaving the box */
function FixCell({
  label,
  value,
  onSave,
}: {
  label: string;
  value: string;
  onSave: (text: string) => void;
}) {
  const [text, setText] = useState(value);
  const save = () => {
    if (text.trim() !== value) onSave(text);
  };
  return (
    <span className={styles.fix}>
      <Input
        aria-label={label}
        value={text}
        maxLength={300}
        onChange={e => setText(e.target.value)}
        onBlur={save}
        onKeyDown={e => e.key === 'Enter' && save()}
      />
    </span>
  );
}

/** All cells of one row, as they are in the file */
function EditRow({
  fields,
  cells,
  onSave,
  onLeaveOut,
}: {
  fields: { id: ImportField; label: string }[];
  cells: ImportRow;
  onSave: (cells: ImportRow) => void;
  onLeaveOut: () => void;
}) {
  const [draft, setDraft] = useState(cells);
  return (
    <div className={styles.edit}>
      <div className={styles.columns}>
        {fields.map(f => (
          <Field key={f.id} label={f.label}>
            <Input
              value={draft[f.id] ?? ''}
              maxLength={300}
              onChange={e => setDraft({ ...draft, [f.id]: e.target.value })}
            />
          </Field>
        ))}
      </div>
      <div className={styles.buttons}>
        <Button variant="primary" onClick={() => onSave(draft)}>
          Done
        </Button>
        <Button variant="ghost" onClick={onLeaveOut}>
          Leave out
        </Button>
      </div>
    </div>
  );
}
