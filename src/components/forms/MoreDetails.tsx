/**
 * MoreDetails: the collapsed "More details" group at the end of a form, for optional
 * fields that are rarely filled (docs/features/detail-pages-ui.md "Forms").
 */
import type { ReactNode } from 'react';
import styles from './MoreDetails.module.css';

export function MoreDetails({
  children,
  label = 'More details',
}: {
  children: ReactNode;
  label?: string;
}) {
  return (
    <details className={styles.more}>
      <summary className={styles.summary}>{label}</summary>
      <div className={styles.body}>{children}</div>
    </details>
  );
}
