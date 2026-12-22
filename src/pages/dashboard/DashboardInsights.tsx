import type { DashboardSummary } from '../../types';
import { CashChart, ProfitSection } from './DashboardCharts';
import { HeadlineNumbers } from './HeadlineNumbers';
import { IncomeAndSpending } from './IncomeAndSpending';
import { istMonthLabel } from './dashboardFormat';
import { MoneyToCollect } from './MoneyToCollect';
import { StockAtWork } from './StockAtWork';
import { TopClients } from './TopClients';
import styles from './Dashboard.module.css';

/**
 * The dashboard, top to bottom: last month's four numbers, profit and cash by month, then money
 * to collect beside stock at work, then top clients beside income and spending. A section shows only when the
 * summary has its key (the role can read its source); its series is not requested otherwise.
 */
export function DashboardInsights({
  businessId,
  summary,
}: {
  businessId: string;
  summary: DashboardSummary;
}) {
  const { lastMonth, aging, onRentPct } = summary;
  const showCash = summary.collectedThisMonth !== undefined;
  const pair = [aging, onRentPct].filter(v => v !== undefined).length === 2;
  const { topClients, otherClients, incomeSplit, spendingLastMonth } = summary;
  const clients = topClients && otherClients;
  const money = incomeSplit || spendingLastMonth;
  return (
    <div className={styles.sections}>
      {lastMonth && (
        <HeadlineNumbers
          businessId={businessId}
          lastMonth={lastMonth}
          profitFy={summary.profitFy}
        />
      )}
      {lastMonth && <ProfitSection businessId={businessId} />}
      {showCash && (
        <CashChart businessId={businessId} depositsHeld={summary.depositsHeld?.amount} />
      )}
      <div className={pair ? styles.pair : styles.single}>
        {aging && (
          <MoneyToCollect
            businessId={businessId}
            aging={aging}
            collectionRate={summary.collectionRate12m}
            avgDaysToPay={summary.avgDaysToPay}
          />
        )}
        {onRentPct !== undefined && (
          <StockAtWork
            businessId={businessId}
            onRentPct={onRentPct}
            rentPerDay={summary.rentPerDay}
            activeSites={summary.activeSites}
            stockReturn={summary.stockReturn}
            topItems={summary.topItems}
          />
        )}
      </div>
      {(clients || money) && (
        <div className={clients && money ? styles.pair : styles.single}>
          {clients && <TopClients topClients={topClients} otherClients={otherClients} />}
          {money && (
            <IncomeAndSpending
              monthLabel={istMonthLabel(-1)}
              incomeSplit={incomeSplit}
              spending={spendingLastMonth}
            />
          )}
        </div>
      )}
    </div>
  );
}
