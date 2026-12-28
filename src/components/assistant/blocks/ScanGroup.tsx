import { useState, type ReactNode } from 'react';
import type { AssistantJobItem } from '../../../types';
import { formatDate } from '../../../utils/format';
import { Button, DocNumber, Dot, NotAdded } from '../../ui';
import { scanOf } from './scanRows';
import styles from './ScanReview.module.css';

export interface ScanGroupProps {
  title: string;
  tone?: 'warning';
  items: AssistantJobItem[];
  /** Rows shown before "Show all"; every row without it */
  limit?: number;
  /** What to check, shown in place of party and date */
  reasonOf?: (item: AssistantJobItem) => string | undefined;
  numberOf?: (item: AssistantJobItem) => string | null | undefined;
  /** Controls at the right end of a row */
  controls: (item: AssistantJobItem, name: string) => ReactNode;
}

/** A titled group of scanned challans, two short lines each. Nothing when it is empty. */
export function ScanGroup({
  title,
  tone,
  items,
  limit = Infinity,
  reasonOf,
  numberOf = i => scanOf(i)?.challanNumber,
  controls,
}: ScanGroupProps) {
  const [all, setAll] = useState(false);
  if (!items.length) return null;
  const shown = all ? items : items.slice(0, limit);

  return (
    <section>
      <h3 className={`${styles.group} ${tone ? styles[tone] : ''}`}>
        {title} <span className={`mono ${styles.count}`}>{items.length}</span>
      </h3>
      <ul className={styles.rows} aria-label={title}>
        {shown.map(item => {
          const scan = scanOf(item)!;
          const number = numberOf(item);
          const reason = reasonOf?.(item);
          return (
            <li key={item.key} className={styles.row}>
              <div className={styles.facts}>
                <span className={styles.title}>
                  <Dot tone={scan.draft.type === 'delivery' ? 'info' : 'warning'} />
                  {number ? <DocNumber value={number} /> : item.label}
                </span>
                <span className={`${styles.meta} ${reason ? styles.warning : ''}`}>
                  {reason ?? (
                    <>
                      {scan.partyName ?? <NotAdded>No party</NotAdded>}
                      {scan.siteCode && <> · {scan.siteCode}</>}
                      {scan.draft.date && <> · {formatDate(scan.draft.date)}</>}
                    </>
                  )}
                </span>
              </div>
              <div className={styles.controls}>{controls(item, number ?? item.label)}</div>
            </li>
          );
        })}
      </ul>
      {items.length > shown.length && (
        <Button size="sm" variant="ghost" onClick={() => setAll(true)}>
          Show all {items.length}
        </Button>
      )}
    </section>
  );
}
