import {
  ChartCard,
  ChartExample,
  MeterList,
  TextLink,
  type MeterListRow,
  type MeterTone,
} from '../../components/ui';
import type { Aging, AgingKey } from '../../types';
import { BillingTrend } from './DashboardCharts';
import { ShortAmount } from './ShortAmount';
import styles from './Dashboard.module.css';

const BUCKETS: Record<AgingKey, { label: string; tone: MeterTone; text?: string }> = {
  '0-30': { label: '0–30 days', tone: 'info' },
  '31-60': { label: '31–60 days', tone: 'info' },
  '61-90': { label: '61–90 days', tone: 'warning', text: styles.warning },
  '90+': { label: '90+ days', tone: 'danger', text: styles.negative },
};

/** Collection rate colour: ≥ 90% green, ≥ 75% amber, else red */
const rateClass = (pct: number) =>
  pct >= 90 ? styles.positive : pct >= 75 ? styles.warning : styles.negative;

/**
 * What clients still owe, how much of what was billed came in (12 months) and how fast, the
 * outstanding split by age, and billed vs collected by month.
 */
export function MoneyToCollect({
  businessId,
  aging,
  collectionRate,
  avgDaysToPay,
}: {
  businessId: string;
  aging: Aging;
  collectionRate?: number | null;
  avgDaysToPay?: number | null;
}) {
  const { buckets, total } = aging;
  const rate = collectionRate == null ? null : Math.round(collectionRate);
  const rows: MeterListRow[] =
    total > 0
      ? buckets.map(b => ({
          key: b.key,
          label: BUCKETS[b.key].label,
          detail: (
            <span className={`mono ${BUCKETS[b.key].text ?? ''}`}>
              <ShortAmount value={b.amount} />
            </span>
          ),
          segments: [
            { value: b.amount, tone: BUCKETS[b.key].tone, label: BUCKETS[b.key].label },
            { value: Math.max(0, total - b.amount), tone: 'muted', label: 'Other ages' },
          ],
        }))
      : [];
  return (
    <ChartCard
      title="Money to collect"
      fitContent
      headline={
        <>
          <span className={styles.warning}>
            <ShortAmount value={Math.max(0, total)} />
          </span>{' '}
          outstanding
          {rate !== null && (
            <>
              {' · '}
              <span className={rateClass(rate)}>{rate}%</span> collected
            </>
          )}
          {avgDaysToPay != null && <> · {Math.round(avgDaysToPay)} days to get paid</>}
        </>
      }
      actions={
        <>
          <TextLink to="/bills?status=overdue">Overdue bills →</TextLink>
          <TextLink to="/reports/outstanding-summary?run=1">Who owes most →</TextLink>
        </>
      }
    >
      <div className={styles.split}>
        <div className={styles.sectionBody}>
          <MeterList
            aria-label="Outstanding by age"
            rows={rows}
            empty={
              <ChartExample
                shape="rows"
                what="Nothing outstanding"
                when="Unpaid bills show here, by how old they are."
              />
            }
          />
        </div>
        <BillingTrend businessId={businessId} />
      </div>
    </ChartCard>
  );
}
