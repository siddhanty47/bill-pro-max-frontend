import { TabPanel, Tabs } from '../../../components/ui';
import type { DashboardSummary } from '../../../types';
import { CashChart, ProfitSection } from '../DashboardCharts';
import { IncomeAndSpending } from '../IncomeAndSpending';
import { istMonthLabel } from '../dashboardFormat';
import { MoneyToCollect } from '../MoneyToCollect';
import { StockAtWork } from '../StockAtWork';
import { TopClients } from '../TopClients';
import { insightTabs, type InsightTab } from './homeMetrics';
import styles from './Home.module.css';

/**
 * The full dashboard sections, one at a time behind tabs: only the open tab mounts, so only its
 * charts load.
 */
export function InsightTabs({
  businessId,
  summary,
  tab,
  onTab,
}: {
  businessId: string;
  summary: DashboardSummary;
  tab: InsightTab;
  onTab: (tab: InsightTab) => void;
}) {
  const tabs = insightTabs(summary);
  if (tabs.length === 0) return null;
  const active = tabs.some(t => t.id === tab) ? tab : tabs[0].id;
  const { topClients, otherClients, incomeSplit, spendingLastMonth } = summary;
  return (
    <section className={styles.insights} aria-labelledby="home-insights">
      <h2 id="home-insights" className={styles.sectionTitle}>
        Insights
      </h2>
      <Tabs
        idPrefix="insights"
        tabs={tabs}
        activeTab={active}
        onChange={id => onTab(id as InsightTab)}
      />
      <TabPanel idPrefix="insights" tabId={active} className={styles.panel}>
        {active === 'profit' && <ProfitSection businessId={businessId} />}
        {active === 'cash' && (
          <CashChart businessId={businessId} depositsHeld={summary.depositsHeld?.amount} />
        )}
        {active === 'collect' && summary.aging && (
          <MoneyToCollect
            businessId={businessId}
            aging={summary.aging}
            collectionRate={summary.collectionRate12m}
            avgDaysToPay={summary.avgDaysToPay}
          />
        )}
        {active === 'stock' && summary.onRentPct !== undefined && (
          <StockAtWork
            businessId={businessId}
            onRentPct={summary.onRentPct}
            rentPerDay={summary.rentPerDay}
            activeSites={summary.activeSites}
            stockReturn={summary.stockReturn}
            topItems={summary.topItems}
          />
        )}
        {active === 'clients' && (
          <>
            {topClients && otherClients && (
              <TopClients topClients={topClients} otherClients={otherClients} />
            )}
            {(incomeSplit || spendingLastMonth) && (
              <IncomeAndSpending
                monthLabel={istMonthLabel(-1)}
                incomeSplit={incomeSplit}
                spending={spendingLastMonth}
              />
            )}
          </>
        )}
      </TabPanel>
    </section>
  );
}
