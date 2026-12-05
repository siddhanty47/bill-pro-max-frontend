import type { ReactNode } from 'react';
import { Card, Notice } from '../ui';
import styles from './StatementPreview.module.css';

interface StatementShellProps {
  /** e.g. "Ledger statement" */
  title: string;
  /** Omitted for business-wide reports */
  partyName?: string;
  /** Period / as-of line under the title. */
  period: string;
  /** Rendered inside the statement card (usually its table). */
  body?: ReactNode;
  /** Shown instead of the body when the period has nothing. */
  emptyMessage?: string;
  /** Headline figures (`StatementSummary`), above the card as on the PDF */
  summary?: ReactNode;
  /** Rendered below the card (extra cards). */
  children?: ReactNode;
}

/** One card per statement: its summary figures, then title, period and the table. */
export function StatementShell({
  title,
  partyName,
  period,
  body,
  emptyMessage,
  summary,
  children,
}: StatementShellProps) {
  return (
    <div className={styles.stack}>
      {!emptyMessage && summary}
      <Card title={partyName ? `${title} · ${partyName}` : title} subtitle={period} padded={false}>
        {emptyMessage ? (
          <div className={styles.notice}>
            <Notice tone="info">{emptyMessage}</Notice>
          </div>
        ) : (
          body
        )}
      </Card>
      {!emptyMessage && children}
    </div>
  );
}

export function StatementSummary({ children }: { children: ReactNode }) {
  return <div className={styles.summaryGrid}>{children}</div>;
}
