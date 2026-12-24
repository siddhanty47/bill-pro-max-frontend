import { Meter, type MeterTone } from '../../../components/ui';
import { formatMoneyCompact } from '../../../utils/format';
import type { Aging, AgingKey } from '../../../types';
import { clampPct, fmtCount } from '../dashboardFormat';
import { ShortAmount } from '../ShortAmount';
import type { InsightTab } from './homeMetrics';
import styles from './Home.module.css';

const AGE: Record<AgingKey, { label: string; tone: MeterTone }> = {
  '0-30': { label: '0–30 days', tone: 'info' },
  '31-60': { label: '31–60 days', tone: 'info' },
  '61-90': { label: '61–90 days', tone: 'warning' },
  '90+': { label: '90+ days', tone: 'danger' },
};

/**
 * Two tiles side by side: what clients owe (bar split by age) and how much stock is on rent.
 * A tap opens that Insights tab.
 */
export function GlanceTiles({
  aging,
  collectionRate,
  onRentPct,
  rentPerDay,
  activeSites,
  onOpen,
}: {
  aging?: Aging;
  collectionRate?: number | null;
  onRentPct?: number;
  rentPerDay?: number;
  activeSites?: number;
  onOpen: (tab: InsightTab) => void;
}) {
  if (!aging && onRentPct === undefined) return null;
  const pct = onRentPct === undefined ? 0 : Math.round(clampPct(onRentPct));
  const stockNote = [
    rentPerDay !== undefined ? `${formatMoneyCompact(rentPerDay)} a day` : '',
    activeSites !== undefined
      ? `${fmtCount(activeSites)} ${activeSites === 1 ? 'site' : 'sites'}`
      : '',
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <div className={styles.glance}>
      {aging && (
        <button type="button" className={styles.tile} onClick={() => onOpen('collect')}>
          <span className={styles.tileLabel}>To collect</span>
          <span className={`${styles.tileValue} ${styles.warning}`}>
            <ShortAmount value={Math.max(0, aging.total)} />
          </span>
          {aging.total > 0 && (
            <Meter
              hideLegend
              segments={aging.buckets.map(b => ({
                value: b.amount,
                tone: AGE[b.key].tone,
                label: AGE[b.key].label,
              }))}
            />
          )}
          {collectionRate != null && (
            <span className={styles.tileNote}>{Math.round(collectionRate)}% collected</span>
          )}
        </button>
      )}
      {onRentPct !== undefined && (
        <button type="button" className={styles.tile} onClick={() => onOpen('stock')}>
          <span className={styles.tileLabel}>Stock on rent</span>
          <span className={styles.tileValue}>{pct}%</span>
          <Meter
            hideLegend
            segments={[
              { value: pct, tone: 'accent', label: 'On rent' },
              { value: 100 - pct, tone: 'muted', label: 'In yard' },
            ]}
          />
          {stockNote && <span className={styles.tileNote}>{stockNote}</span>}
        </button>
      )}
    </div>
  );
}
