import { FitAmount, StatCard } from '../../components/ui';
import { MONTH_TO_DATE_MAX_AGE, useGetMonthToDateQuery } from '../../api/dashboardApi';
import type { DashboardSummary, Trend } from '../../types';
import { clampPct, dayRange, fmtCount, istMonthLabel, monthChange } from './dashboardFormat';
import { ChangeText } from './ChangeText';
import styles from './Dashboard.module.css';

const FLIP = { positive: 'negative', negative: 'positive' } as const;

/**
 * StatCard note + tone for a month-on-month trend. `moreIsWorse` flips the tone (expenses:
 * a rise is bad news).
 */
function trendNote(trend: Trend, moreIsWorse = false, against?: string) {
  const { change, tone } = monthChange(trend, against);
  return {
    note: change && <ChangeText change={change} />,
    noteTone: tone && moreIsWorse ? FLIP[tone] : tone,
  };
}

const money = (n: number) => <FitAmount value={n} />;

/** Rent from the 1st to today, priced on its own request so the other tiles never wait */
function RunningBillTile({ businessId }: { businessId: string }) {
  const { data, isError } = useGetMonthToDateQuery(businessId, {
    skip: !businessId,
    refetchOnMountOrArgChange: MONTH_TO_DATE_MAX_AGE,
  });
  if (isError && !data) {
    return (
      <StatCard
        compact
        label="Running bill this month"
        value="—"
        note="Could not work out"
        noteTone="warning"
      />
    );
  }
  const note =
    data && (data.failedSites > 0 ? 'Some sites not counted' : dayRange(data.from, data.to));
  return (
    <StatCard
      compact
      label="Running bill this month"
      value={data ? money(data.amount) : '…'}
      note={note}
      noteTone={data && data.failedSites > 0 ? 'warning' : undefined}
    />
  );
}

/**
 * The KPI row, compact; a tile is left out when its summary key is absent (the role can't read
 * it). Order: billed last month (bills are dated at month end, so this month reads near zero
 * until the last day) and the running bill, collected, expenses when there were any, deposits,
 * rent per day, the stock pair, days to pay. An older backend without `billedLastMonth` gets
 * "Billed this month" and no running bill.
 */
export function KpiTiles({
  summary,
  businessId,
}: {
  summary: DashboardSummary;
  businessId: string;
}) {
  const {
    billedThisMonth,
    billedLastMonth,
    collectedThisMonth,
    paidOutThisMonth,
    expenses: breakdown,
    expensesThisMonth = paidOutThisMonth, // an older backend sends payouts only
    avgDaysToPay,
    onRentPct,
    activeSites,
    rentPerDay,
    depositsHeld,
  } = summary;
  const expenses: Trend | undefined = breakdown
    ? { value: breakdown.total, previous: breakdown.lastMonthTotal }
    : expensesThisMonth;
  // Purchases, payouts and salaries: the tile shows only when this or last month had any
  const showExpenses = Boolean(expenses?.value || expenses?.previous);
  return (
    <div className={styles.tiles}>
      {billedLastMonth ? (
        <>
          <StatCard
            compact
            label="Billed last month"
            value={money(billedLastMonth.value)}
            {...trendNote(billedLastMonth, false, istMonthLabel(-2))}
          />
          <RunningBillTile businessId={businessId} />
        </>
      ) : (
        billedThisMonth && (
          <StatCard
            compact
            label="Billed this month"
            value={money(billedThisMonth.value)}
            {...trendNote(billedThisMonth)}
          />
        )
      )}
      {collectedThisMonth && (
        <StatCard
          compact
          label="Collected this month"
          value={money(collectedThisMonth.value)}
          {...trendNote(collectedThisMonth)}
        />
      )}
      {showExpenses && expenses && (
        <StatCard
          compact
          label="Expenses this month"
          value={money(expenses.value)}
          {...trendNote(expenses, true)}
        />
      )}
      {depositsHeld && depositsHeld.amount > 0 && (
        <StatCard
          compact
          label="Deposits held"
          value={money(depositsHeld.amount)}
          note={`${fmtCount(depositsHeld.parties)} ${depositsHeld.parties === 1 ? 'party' : 'parties'}`}
        />
      )}
      {rentPerDay !== undefined && (
        <StatCard compact label="Rent per day" value={money(rentPerDay)} />
      )}
      {onRentPct !== undefined && (
        <StatCard compact label="Stock on rent" value={`${Math.round(clampPct(onRentPct))}%`} />
      )}
      {activeSites !== undefined && (
        <StatCard compact label="Active sites" value={fmtCount(activeSites)} />
      )}
      {avgDaysToPay !== undefined &&
        (avgDaysToPay === null ? (
          <StatCard compact label="Avg days to get paid" note="Not enough data" />
        ) : (
          <StatCard
            compact
            label="Avg days to get paid"
            value={fmtCount(Math.round(avgDaysToPay))}
          />
        ))}
    </div>
  );
}
