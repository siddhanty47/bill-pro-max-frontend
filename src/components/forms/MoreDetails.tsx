/**
 * MoreDetails: a closed section of a form for optional fields that are rarely filled
 * (docs/features/detail-pages-ui.md "Forms"). A full-width button with an arrow; the line
 * under its name says what is inside, or the values once something is filled.
 * `formUx` opens it when a field inside has a mistake.
 */
import type { ReactNode } from 'react';
import { Icon } from '../ui';
import styles from './MoreDetails.module.css';

export type MoreDetailsItem = {
  label: string;
  /** What is filled in, as shown ("₹450"); empty when nothing is */
  value?: string | null | false;
};

/** "Description" → "description", but "HSN code" stays */
const lowerFirst = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

export function MoreDetails({
  children,
  label = 'More details',
  items,
}: {
  children: ReactNode;
  label?: string;
  /** The fields inside, in order */
  items: MoreDetailsItem[];
}) {
  const filled = items.filter(i => i.value);
  const line = filled.length
    ? filled.map(i => `${i.label}: ${i.value}`).join(' · ')
    : items.map((i, n) => (n === 0 ? i.label : lowerFirst(i.label))).join(', ');
  return (
    <details className={styles.more}>
      <summary className={styles.summary}>
        <span className={styles.text}>
          <span className={styles.label}>{label}</span>
          <span className={styles.line}>{line}</span>
        </span>
        <Icon name="chevron-down" size={18} className={styles.arrow} />
      </summary>
      <div className={styles.body}>{children}</div>
    </details>
  );
}
