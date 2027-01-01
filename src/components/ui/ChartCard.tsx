import { useId, useState, type ReactNode } from 'react';
import type { RangeKey } from '../../types';
import { PHONE_QUERY, useMediaQuery } from '../../hooks/useMediaQuery';
import { Card } from './Card';
import { Icon } from './Icon';
import { SegmentedControl } from './SegmentedControl';
import { CoinChart } from './CoinLoader';
import { SkeletonGroup } from './Skeleton';
import styles from './ChartCard.module.css';

export type ChartCardProps = {
  title: string;
  /** Muted line under the title (the data source, cadence). */
  subtitle?: string;
  /** One line above the chart, e.g. the latest value or period total. */
  headline?: ReactNode;
  /** Range options shown under the chart; omit for a chart with no range choice. */
  presets?: RangeKey[];
  range?: RangeKey;
  onRangeChange?: (range: RangeKey) => void;
  /** Shown in place of the chart: a muted message, or a `ChartExample`. */
  empty?: ReactNode;
  loading?: boolean;
  /** Header actions, e.g. an "All stock →" link button. */
  actions?: ReactNode;
  /** Body takes its content's height instead of the chart height (a list, not a chart). */
  fitContent?: boolean;
  /** Muted line(s) under the chart, e.g. how its numbers are worked out. */
  footnote?: ReactNode;
  /**
   * Phones only: the card starts closed, showing the title and `headline` as a summary; a tap
   * opens it. Open/closed is remembered per `id`. Desktop is always open.
   */
  collapsible?: { id: string };
  children: ReactNode;
};

const rangeLabel = (r: RangeKey) => (r === 'ALL' ? 'All' : r);

/** A card around one chart: headline, the chart body, and range presets underneath. */
export function ChartCard({
  title,
  subtitle,
  headline,
  presets,
  range,
  onRangeChange,
  empty,
  loading,
  fitContent,
  actions,
  footnote,
  collapsible,
  children,
}: ChartCardProps) {
  const phone = useMediaQuery(PHONE_QUERY);
  const bodyId = useId();
  const storeKey = collapsible ? `bpm.dash.open.${collapsible.id}` : '';
  const [open, setOpen] = useState(() => {
    // Storage can be blocked (private modes): then the card just starts closed
    try {
      return !!storeKey && localStorage.getItem(storeKey) === '1';
    } catch {
      return false;
    }
  });
  const toggle = () => {
    const next = !open;
    setOpen(next);
    try {
      localStorage.setItem(storeKey, next ? '1' : '0');
    } catch {
      /* storage blocked: open state lasts until reload */
    }
  };
  let body: ReactNode = children;
  if (loading) {
    body = (
      <SkeletonGroup label="Loading chart" className={styles.placeholder}>
        <CoinChart />
      </SkeletonGroup>
    );
  } else if (empty) {
    body = (
      <div className={styles.placeholder}>
        {typeof empty === 'string' ? <p className={styles.empty}>{empty}</p> : empty}
      </div>
    );
  }

  const showHeadline = headline != null && headline !== false;
  const main = (
    <>
      <div className={fitContent ? `${styles.body} ${styles.fit}` : styles.body}>{body}</div>
      {footnote && <div className={styles.footnote}>{footnote}</div>}
      {presets && range && onRangeChange && (
        <div className={styles.presets}>
          <SegmentedControl
            size="sm"
            label="Chart range"
            value={range}
            onChange={onRangeChange}
            options={presets.map(p => ({ value: p, label: rangeLabel(p) }))}
          />
        </div>
      )}
    </>
  );

  if (collapsible && phone) {
    return (
      <Card>
        <button
          type="button"
          className={styles.toggle}
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={toggle}
        >
          <span className={styles.toggleText}>
            <span className={styles.toggleTitle}>{title}</span>
            {showHeadline && <span className={styles.toggleSummary}>{headline}</span>}
          </span>
          <Icon
            name="chevron-down"
            size={16}
            className={open ? `${styles.chevron} ${styles.chevronOpen}` : styles.chevron}
          />
        </button>
        <div id={bodyId} hidden={!open} className={styles.stack}>
          {main}
          {actions && <div className={styles.footActions}>{actions}</div>}
        </div>
      </Card>
    );
  }

  return (
    <Card title={title} subtitle={subtitle} actions={actions}>
      <div className={styles.stack}>
        {showHeadline && <div className={styles.headline}>{headline}</div>}
        {main}
      </div>
    </Card>
  );
}
