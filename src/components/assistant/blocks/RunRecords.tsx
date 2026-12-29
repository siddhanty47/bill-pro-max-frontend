import { useState } from 'react';
import { Button, Icon } from '../../ui';
import { BlockLink } from './BlockLink';
import styles from './DisplayBlocks.module.css';

export interface RunRecord {
  key: string;
  label: string;
  link?: string;
  /** What changed, or why it did not */
  note?: string;
}

/** Records shown before "Show all" */
const FIRST_ROWS = 10;

/** One record: its name, and what changed or why it did not. */
export function RunRow({ record: r, onNavigate }: { record: RunRecord; onNavigate?: () => void }) {
  return (
    <div className={styles.runRow}>
      <span>
        {r.link ? (
          <BlockLink to={r.link} onNavigate={onNavigate}>
            {r.label}
          </BlockLink>
        ) : (
          r.label
        )}
      </span>
      {r.note && <span className={styles.recordSub}>{r.note}</span>}
    </div>
  );
}

/** A line that opens to a list of records: "47 challans", "3 left out". */
export function RunRecords({
  title,
  records,
  onNavigate,
}: {
  title: string;
  records: RunRecord[];
  onNavigate?: () => void;
}) {
  const [all, setAll] = useState(false);
  if (!records.length) return null;
  const shown = all ? records : records.slice(0, FIRST_ROWS);
  return (
    <details className={styles.recordDetails}>
      <summary className={styles.recordSummary}>
        <Icon name="chevron-right" size={14} />
        <span>{title}</span>
      </summary>
      <ul className={styles.runList}>
        {shown.map(r => (
          <li key={r.key}>
            <RunRow record={r} onNavigate={onNavigate} />
          </li>
        ))}
      </ul>
      {records.length > shown.length && (
        <Button size="sm" onClick={() => setAll(true)}>
          Show all {records.length}
        </Button>
      )}
    </details>
  );
}
