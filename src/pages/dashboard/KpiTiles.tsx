import { StatCard } from '../../components/ui';
import { formatMoney } from '../../utils/format';
import type { DashboardSummary, Trend } from '../../types';
import { clampPct, fmtCount, monthChange } from './dashboardFormat';
import { ChangeText } from './ChangeText';
import styles from './Dashboard.module.css';

const FLIP = { positive: 'negative', negative: 'positive' } as const;

/**
 * StatCard note + tone for a month-on-month trend. `moreIsWorse` flips the tone (expenses:
 * a rise is bad news).
 */
function trendNote(trend: Trend, moreIsWorse = false) {
  const { change, tone } = monthChange(trend);
  return {
    note: change && <ChangeText change={change} />,
    noteTone: tone && moreIsWorse ? FLIP[tone] : tone,
  };
}

/**
 * The KPI row; a tile is left out when its summary key is absent (the role can't read it).
 * Order: money (billed, collected, expenses when there were any, rent per day), the stock pair,
 * then days to pay. On a
 * phone money and days-to-pay tiles take a full row and the pair shares one.
 */
export function KpiTiles({ summary }: { summary: DashboardSummary }) {
  const {
    billedThisMonth,
    collectedThisMonth,
    paidOutThisMonth,
    expensesThisMonth = paidOutThisMonth, // an older backend sends payouts only
    avgDaysToPay,
    onRentPct,
    activeSites,
    rentPerDay,
    depositsHeld,
  } = summary;
  // Purchases and payouts: the tile shows only when this or last month had any
  const showExpenses = Boolean(expensesThisMonth?.value || expensesThisMonth?.previous);
  return (
    <div className={styles.tiles}>
      {billedThisMonth && (
        <StatCard
          label="Billed this month"
          value={formatMoney(billedThisMonth.value)}
          {...trendNote(billedThisMonth)}
        />
      )}
      {collectedThisMonth && (
        <StatCard
          label="Collected this month"
          value={formatMoney(collectedThisMonth.value)}
          {...trendNote(collectedThisMonth)}
        />
      )}
      {showExpenses && expensesThisMonth && (
        <StatCard
          label="Expenses this month"
          value={formatMoney(expensesThisMonth.value)}
          {...trendNote(expensesThisMonth, true)}
        />
      )}
      {depositsHeld && depositsHeld.amount > 0 && (
        <StatCard
          label="Deposits held"
          value={formatMoney(depositsHeld.amount)}
          note={`${fmtCount(depositsHeld.parties)} ${depositsHeld.parties === 1 ? 'party' : 'parties'}`}
        />
      )}
      {rentPerDay !== undefined && (
        <StatCard label="Rent per day" value={formatMoney(rentPerDay)} />
      )}
      {onRentPct !== undefined && (
        <StatCard
          className={styles.pairTile}
          label="Stock on rent"
          value={`${Math.round(clampPct(onRentPct))}%`}
        />
      )}
      {activeSites !== undefined && (
        <StatCard className={styles.pairTile} label="Active sites" value={fmtCount(activeSites)} />
      )}
      {avgDaysToPay !== undefined &&
        (avgDaysToPay === null ? (
          <StatCard label="Avg days to get paid" note="Not enough data" />
        ) : (
          <StatCard label="Avg days to get paid" value={fmtCount(Math.round(avgDaysToPay))} />
        ))}
    </div>
  );
}
