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
 * The dashboard, top to bottom: last month's four numbers; profit beside profit %; cash; money
 * to collect, then stock at work, full width with the figures beside the chart; top clients
 * beside income and spending. A section shows only when the summary has its key (the role can
 * read its source); its series is not requested otherwise.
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
