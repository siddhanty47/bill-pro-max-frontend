import { StatCard } from '../../components/ui';
import { MONTH_TO_DATE_MAX_AGE, useGetMonthToDateQuery } from '../../api/dashboardApi';
import { formatMoneyCompact } from '../../utils/format';
import type { LastMonth, ProfitFy, Trend } from '../../types';
import { firstMonthNote, fyLabel, istMonthLabel, marginPct, monthChange } from './dashboardFormat';
import { ChangeText } from './ChangeText';
import { ShortAmount } from './ShortAmount';
import styles from './Dashboard.module.css';

/** ▲▼ change vs the month before last, as a StatCard note */
function change(trend: Trend, against: string) {
  const { change: c, tone } = monthChange(trend, against);
  return { note: c && <ChangeText change={c} />, noteTone: tone };
}

/** Green above zero, red below: profit and cash kept */
const signTone = (n: number) => (n < 0 ? 'negative' : n > 0 ? 'positive' : undefined);

/** "₹4.2L running in Dec": rent from the 1st to today, its own request */
export function RunningNote({ businessId }: { businessId: string }) {
  const { data } = useGetMonthToDateQuery(businessId, {
    skip: !businessId,
    refetchOnMountOrArgChange: MONTH_TO_DATE_MAX_AGE,
  });
  if (!data || data.amount <= 0) return null;
  return (
    <span className={styles.runningNote}>
      {formatMoneyCompact(data.amount)} running in {istMonthLabel(0)}
    </span>
  );
}

/**
 * The four numbers at the top of the dashboard, for the last full month (bills are dated at the
 * month end): profit, billed, collected and cash kept, each against the month before.
 */
export function HeadlineNumbers({
  businessId,
  lastMonth,
  profitFy,
}: {
  businessId: string;
  lastMonth: LastMonth;
  /** Financial year so far: its profit as a % of billing joins the profit note */
  profitFy?: ProfitFy;
}) {
  const { billed, collected, profit, cashKept, stockBought } = lastMonth;
  const month = istMonthLabel(-1);
  const before = istMonthLabel(-2);
  const margin = marginPct(profit.value, billed.value);
  const fyMargin = profitFy ? marginPct(profitFy.profit, profitFy.billed) : null;
  const profitChange = change(profit, before);
  const note = firstMonthNote(lastMonth);
  return (
    <div>
      <div className={styles.headline4}>
        <StatCard
          tone="highlight"
          label={`Profit · ${month}`}
          value={<ShortAmount value={profit.value} />}
          valueTone={signTone(profit.value)}
          note={
            <>
              {profitChange.note}
              {margin !== null && <> · {margin}% of billing</>}
              {profitFy && fyMargin !== null && (
                <>
                  {' · '}
                  {fyMargin}% in {fyLabel(profitFy.from)}
                </>
              )}
            </>
          }
          noteTone={profitChange.noteTone}
        />
        <StatCard
          label={`Billed · ${month}`}
          value={<ShortAmount value={billed.value} />}
          note={
            <>
              {change(billed, before).note}
              <RunningNote businessId={businessId} />
            </>
          }
          noteTone={change(billed, before).noteTone}
        />
        <StatCard
          label={`Collected · ${month}`}
          value={<ShortAmount value={collected.value} />}
          {...change(collected, before)}
        />
        <StatCard
          label={`Cash kept · ${month}`}
          value={<ShortAmount value={cashKept.value} />}
          valueTone={signTone(cashKept.value)}
          note={
            stockBought > 0
              ? `after ${formatMoneyCompact(stockBought)} spent on new stock`
              : change(cashKept, before).note
          }
          noteTone={stockBought > 0 ? undefined : change(cashKept, before).noteTone}
        />
      </div>
      {note && <p className={styles.firstMonth}>{note}</p>}
    </div>
  );
}
