import type { ReactNode } from 'react';
import styles from './Skeleton.module.css';

export type SkeletonShape = 'line' | 'text' | 'title' | 'block' | 'circle';

/**
 * A shimmering placeholder in the shape of content that is still loading (decorative,
 * `aria-hidden`). `className` sizes it (placement only). `text` stands in for a name inside a line. Put a screen's skeletons inside one
 * `SkeletonGroup` so assistive tech hears a single "loading" status.
 */
export function Skeleton({
  shape = 'line',
  className,
}: {
  shape?: SkeletonShape;
  className?: string;
}) {
  return (
    <span
      className={[styles.bone, styles[shape], className ?? ''].filter(Boolean).join(' ')}
      aria-hidden="true"
    />
  );
}

/** One `role="status"` region (busy) around the skeletons of a screen, named by `label`. */
export function SkeletonGroup({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div role="status" aria-label={label} aria-busy="true" className={className}>
      <span className={styles.srOnly}>{label}</span>
      {children}
    </div>
  );
}
