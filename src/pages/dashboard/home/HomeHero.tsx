import { useState } from 'react';
import { SegmentedControl, Skeleton, Sparkline, TrendLabel } from '../../../components/ui';
import { useGetDashboardSeriesQuery } from '../../../api/dashboardApi';
import { formatMoneyCompact } from '../../../utils/format';
import type { LastMonth, ProfitFy } from '../../../types';
import { firstMonthNote, fyLabel, istMonthLabel, marginPct, monthChange } from '../dashboardFormat';
import { RunningNote } from '../HeadlineNumbers';
import { ShortAmount } from '../ShortAmount';
import {
  HERO_METRICS,
  heroSpec,
  heroTrend,
  istMonthLong,
  readHeroMetric,
  saveHeroMetric,
  sparkValues,
  type HeroMetric,
  type InsightTab,
} from './homeMetrics';
import styles from './Home.module.css';

/**
 * The phone Home's one big number: last full month's profit, billing, collections or cash kept
 * (a switch picks, remembered), its change on the month before, one line of context and the
 * last 12 months as a sparkline. "Details" opens the Insights tab with the full chart.
 */
export function HomeHero({
  businessId,
  lastMonth,
  profitFy,
  collectionRate,
  onDetails,
}: {
  businessId: string;
  lastMonth: LastMonth;
  profitFy?: ProfitFy;
  collectionRate?: number | null;
  onDetails: (tab: InsightTab) => void;
}) {
  const [metric, setMetricState] = useState<HeroMetric>(readHeroMetric);
  const setMetric = (m: HeroMetric) => {
    setMetricState(m);
    saveHeroMetric(m);
  };
  const spec = heroSpec(metric);
  const trend = heroTrend(lastMonth, metric);
  const { change, tone } = monthChange(trend, istMonthLabel(-2));
  const { currentData, isError } = useGetDashboardSeriesQuery({
    businessId,
    metric: spec.series,
    range: '1Y',
  });
  const values = currentData ? sparkValues(currentData.points, spec.key) : [];
  const firstMonth = firstMonthNote(lastMonth);
  const negative = trend.value < 0;
  const month = istMonthLong(-1);

  let context: React.ReactNode = null;
  if (metric === 'profit') {
    const margin = marginPct(lastMonth.profit.value, lastMonth.billed.value);
    const fy = profitFy ? marginPct(profitFy.profit, profitFy.billed) : null;
    context = [
      margin !== null ? `${margin}% of billing` : '',
      profitFy && fy !== null ? `${fy}% in ${fyLabel(profitFy.from)}` : '',
    ]
      .filter(Boolean)
      .join(' · ');
  } else if (metric === 'billed') {
    context = <RunningNote businessId={businessId} />;
  } else if (metric === 'collected') {
    context =
      collectionRate != null
        ? `${Math.round(collectionRate)}% of billing collected in 12 months`
        : null;
  } else if (lastMonth.stockBought > 0) {
    context = `After ${formatMoneyCompact(lastMonth.stockBought)} spent on new stock`;
  }

  return (
    <section className={styles.hero} aria-labelledby="home-hero-label">
      <SegmentedControl
        size="sm"
        label="Headline number"
        value={metric}
        onChange={setMetric}
        options={HERO_METRICS.map(s => ({ value: s.value, label: s.label }))}
      />
      <div className={styles.heroFigure}>
        <p id="home-hero-label" className={styles.heroLabel}>
          {spec.label} in {month}
        </p>
        <p className={negative ? `${styles.heroValue} ${styles.negative}` : styles.heroValue}>
          <ShortAmount value={trend.value} />
        </p>
        <div className={styles.heroMeta}>
          {change?.direction && (
            <span className={styles.pill} data-tone={tone}>
              <TrendLabel direction={change.direction}>{change.text}</TrendLabel>
            </span>
          )}
          {context && <span className={styles.heroContext}>{context}</span>}
        </div>
      </div>
      {firstMonth ? (
        <p className={styles.firstMonth}>{firstMonth}</p>
      ) : (
        <div className={styles.sparkBox}>
          {!currentData && !isError ? (
            <Skeleton shape="block" className={styles.sparkSkeleton} />
          ) : values.length >= 2 ? (
            <Sparkline
              values={values}
              tone={negative ? 'danger' : 'accent'}
              label={`${spec.label}, last ${values.length} months`}
              className={styles.spark}
            />
          ) : null}
        </div>
      )}
      <div className={styles.heroFoot}>
        <span className={styles.caption}>Last 12 months</span>
        <button type="button" className={styles.linkButton} onClick={() => onDetails(spec.tab)}>
          Details
        </button>
      </div>
    </section>
  );
}
