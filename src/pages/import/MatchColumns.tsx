import { useState } from 'react';
import { getErrorMessage } from '../../api/baseApi';
import { useReadImportMutation } from '../../api/importApi';
import { Button, Card, Field, Notice, SegmentedControl, Select } from '../../components/ui';
import type { ImportField, ImportKind, ImportTable, RatePer } from '../../types';
import { columnLabel, KINDS } from './importText';
import styles from './Import.module.css';

export type Columns = { match: ImportTable['match']; ratePer: RatePer };

/** Step 2: which column holds what. Already filled in with our guess. */
export function MatchColumns({
  businessId,
  kind,
  file,
  table,
  value,
  onChange,
  onRead,
  onBack,
  onNext,
}: {
  businessId: string;
  kind: ImportKind;
  file: File;
  table: ImportTable;
  value: Columns;
  onChange: (value: Columns) => void;
  onRead: (file: File, table: ImportTable) => void;
  onBack: () => void;
  onNext: () => void;
}) {
  const [read, { isLoading }] = useReadImportMutation();
  const [error, setError] = useState<string>();
  const { match } = value;

  const pick = (field: ImportField, column: string) => {
    const next = { ...match };
    delete next[field];
    if (column) {
      const i = Number(column);
      // A column says one thing: taking it here frees it elsewhere
      for (const other of Object.keys(next) as ImportField[])
        if (next[other] === i) delete next[other];
      next[field] = i;
    }
    onChange({ ...value, match: next });
  };
  const changeSheet = async (sheet: string) => {
    setError(undefined);
    try {
      onRead(file, await read({ businessId, kind, file, sheet }).unwrap());
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <Card
      title={table.fileName}
      subtitle={`${table.rows.length.toLocaleString('en-IN')} ${table.rows.length === 1 ? 'row' : 'rows'}`}
    >
      <div className={styles.stack}>
        {table.sheets.length > 1 && (
          <Field label="Sheet">
            <Select
              value={table.sheet}
              disabled={isLoading}
              onChange={e => void changeSheet(e.target.value)}
            >
              {table.sheets.map(s => (
                <option key={s}>{s}</option>
              ))}
            </Select>
          </Field>
        )}
        <div className={styles.columns}>
          {KINDS[kind].fields.map(f => (
            <Field key={f.id} label={f.label} required={f.id === 'name'}>
              <Select value={match[f.id] ?? ''} onChange={e => pick(f.id, e.target.value)}>
                <option value="">Not in the file</option>
                {table.columns.map((_, i) => (
                  <option key={i} value={i}>
                    {columnLabel(table, i)}
                  </option>
                ))}
              </Select>
            </Field>
          ))}
        </div>
        {match.rate !== undefined && (
          <div className={styles.question}>
            <p className={styles.rowTitle}>The rent rate in the file is for</p>
            <SegmentedControl
              label="Rate is for"
              options={[
                { value: 'day', label: 'One day' },
                { value: 'month', label: 'One month' },
              ]}
              value={value.ratePer}
              onChange={ratePer => onChange({ ...value, ratePer })}
            />
          </div>
        )}
        {error && <Notice tone="danger">{error}</Notice>}
        <div className={styles.buttons}>
          <Button
            variant="primary"
            size="lg"
            disabled={match.name === undefined || isLoading}
            onClick={onNext}
          >
            Check the rows
          </Button>
          <Button size="lg" variant="ghost" onClick={onBack}>
            Another file
          </Button>
        </div>
      </div>
    </Card>
  );
}
