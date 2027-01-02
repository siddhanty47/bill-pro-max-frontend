import type { ReactNode } from 'react';
import { Picture, type PictureName } from '../pictures';
import styles from './EmptyState.module.css';

export type EmptyStateProps = {
  title: string;
  /** One sentence: what will be here, for a list that has nothing yet (not for "no match") */
  hint?: string;
  action?: ReactNode;
  /** For a page that has nothing yet: what will be here. Not for "no match" or inside a section */
  picture?: PictureName;
};

export function EmptyState({ title, hint, action, picture }: EmptyStateProps) {
  return (
    <div className={styles.empty}>
      {picture && <Picture name={picture} play className={styles.picture} />}
      <p className={hint ? `${styles.title} ${styles.strong}` : styles.title}>{title}</p>
      {hint && <p className={styles.hint}>{hint}</p>}
      {action}
    </div>
  );
}
