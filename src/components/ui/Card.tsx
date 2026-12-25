import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import styles from './Card.module.css';

export type CardProps = {
  title?: string;
  /** Muted secondary line under the title (period, as-of date). */
  subtitle?: string;
  to?: string;
  count?: number;
  countTone?: 'danger' | 'neutral';
  actions?: ReactNode;
  padded?: boolean;
  /** Phones: edge to edge with no frame, for the one list a page is about */
  flush?: boolean;
  className?: string;
  children?: ReactNode;
};

export function Card({
  title,
  subtitle,
  to,
  count,
  countTone = 'neutral',
  actions,
  padded = true,
  flush = false,
  className,
  children,
}: CardProps) {
  const classes = [
    styles.card,
    to ? styles.clickable : '',
    flush ? styles.flush : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');
  const content = (
    <>
      {(title || actions) && (
        <div className={styles.head}>
          {title && (
            <div className={styles.heading}>
              <h2 className={styles.title}>
                {title}
                {count !== undefined && (
                  <span className={`${styles.count} ${styles[countTone]}`}>{count}</span>
                )}
              </h2>
              {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
            </div>
          )}
          {actions && <div className={styles.actions}>{actions}</div>}
        </div>
      )}
      {padded ? <div className={styles.body}>{children}</div> : children}
    </>
  );
  return to ? (
    <Link to={to} className={classes}>
      {content}
    </Link>
  ) : (
    <section className={classes}>{content}</section>
  );
}
