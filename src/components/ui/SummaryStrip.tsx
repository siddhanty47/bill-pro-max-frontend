/**
 * SummaryStrip: the 3–5 key facts of a record, read-only, right under the page
 * header (detail pages) or above a list. One row on desktop, a 2×2 grid on phones.
 */
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { NotAdded } from './NotAdded';
import { Skeleton, SkeletonGroup } from './Skeleton';
import type { ValueTone } from './status';
import styles from './SummaryStrip.module.css';

export type SummaryItem = {
  label: string;
  value: ReactNode;
  /** Numbers, amounts, codes, phone numbers */
  mono?: boolean;
  tone?: ValueTone;
  /** In-app link (router) */
  to?: string;
  /** External/protocol link, e.g. `tel:` */
  href?: string;
  /** Short muted line under the value: text, or a `TrendLabel` */
  hint?: ReactNode;
  /** Phones: this is the fact that leads (with the strip's `lead`) */
  lead?: boolean;
};

export type SummaryStripProps = {
  items: SummaryItem[];
  'aria-label'?: string;
  /** Phones: one fact leads, large on its own row (the item marked `lead`, else the first) */
  lead?: boolean;
  /** The facts are still loading: three bones in the strip's own frame */
  loading?: boolean;
};

function isEmpty(value: ReactNode) {
  return value === undefined || value === null || value === '';
}

export function SummaryStrip({
  items,
  'aria-label': ariaLabel,
  lead = false,
  loading = false,
}: SummaryStripProps) {
  if (loading) {
    return (
      <SkeletonGroup
        label={`Loading ${(ariaLabel ?? 'summary').toLowerCase()}`}
        className={styles.strip}
      >
        {[1, 2, 3].map(n => (
          <div key={n} className={styles.item}>
            <Skeleton className={styles.boneLabel} />
            <Skeleton shape="title" className={styles.boneValue} />
          </div>
        ))}
      </SkeletonGroup>
    );
  }
  if (items.length === 0) return null;
  const leader = lead ? (items.find(i => i.lead) ?? items[0]) : undefined;
  return (
    <dl
      className={leader ? `${styles.strip} ${styles.withLead}` : styles.strip}
      aria-label={ariaLabel}
    >
      {items.map(item => {
        const empty = isEmpty(item.value);
        const valueClass = [
          styles.value,
          item.mono && !empty ? 'mono' : '',
          item.tone ? styles[`tone-${item.tone}`] : '',
        ]
          .filter(Boolean)
          .join(' ');
        const content = empty ? (
          <NotAdded />
        ) : item.to ? (
          <Link to={item.to} className={styles.link}>
            {item.value}
          </Link>
        ) : item.href ? (
          <a href={item.href} className={styles.link}>
            {item.value}
          </a>
        ) : (
          item.value
        );
        return (
          <div
            key={item.label}
            className={item === leader ? `${styles.item} ${styles.lead}` : styles.item}
          >
            <dt className={styles.label}>{item.label}</dt>
            <dd className={valueClass}>
              {content}
              {item.hint && <span className={styles.hint}>{item.hint}</span>}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
