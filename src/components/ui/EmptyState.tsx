import type { ReactNode } from 'react';
import styles from './EmptyState.module.css';

export type EmptyStateProps = {
  title: string;
  /** One sentence: what will be here, for a list that has nothing yet (not for "no match") */
  hint?: string;
  action?: ReactNode;
};

export function EmptyState({ title, hint, action }: EmptyStateProps) {
  return (
    <div className={styles.empty}>
      <div className={styles.text}>
        <p className={hint ? `${styles.title} ${styles.strong}` : styles.title}>{title}</p>
        {hint && <p className={styles.hint}>{hint}</p>}
      </div>
      {action}
    </div>
  );
}
