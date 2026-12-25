import { Skeleton, SkeletonGroup } from './Skeleton';
import styles from './SkeletonRows.module.css';

export type SkeletonRowsProps = {
  /** What is loading, for screen readers (default "Loading…") */
  message?: string;
  /** How many rows (default 4) */
  rows?: number;
};

/**
 * Rows of bones for a list, table or section that is still loading, so the page around it
 * shows at once and nothing jumps. A `DataTable` draws its own with `loading`.
 */
export function SkeletonRows({ message = 'Loading…', rows = 4 }: SkeletonRowsProps) {
  return (
    <SkeletonGroup label={message} className={styles.rows}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className={styles.row}>
          <Skeleton className={styles.name} />
          <Skeleton className={styles.value} />
        </div>
      ))}
    </SkeletonGroup>
  );
}
