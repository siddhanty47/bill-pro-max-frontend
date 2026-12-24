import { useRef, useState } from 'react';
import type { DashboardSummary } from '../../../types';
import { GlanceTiles } from './GlanceTiles';
import { HomeHero } from './HomeHero';
import { InsightTabs } from './InsightTabs';
import { NeedsAttention } from './NeedsAttention';
import { QuickActions } from './QuickActions';
import { insightTabs, readInsightTab, saveInsightTab, type InsightTab } from './homeMetrics';
import styles from './Home.module.css';

/**
 * Home on phones, most-glanced first: one headline number with its trend, four quick actions,
 * what needs attention, two glance tiles, then every chart behind Insights tabs.
 */
export function PhoneHome({
  businessId,
  summary,
}: {
  businessId: string;
  summary: DashboardSummary;
}) {
  const [tab, setTabState] = useState<InsightTab>(() =>
    readInsightTab(insightTabs(summary).map(t => t.id))
  );
  const insights = useRef<HTMLDivElement>(null);
  const setTab = (t: InsightTab) => {
    setTabState(t);
    saveInsightTab(t);
  };
  // Details / a glance tile: open that tab and bring it into view
  const openTab = (t: InsightTab) => {
    setTab(t);
    insights.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  };
  return (
    <div className={styles.home}>
      {summary.lastMonth && (
        <HomeHero
          businessId={businessId}
          lastMonth={summary.lastMonth}
          profitFy={summary.profitFy}
          collectionRate={summary.collectionRate12m}
          onDetails={openTab}
        />
      )}
      <QuickActions />
      <NeedsAttention businessId={businessId} />
      <GlanceTiles
        aging={summary.aging}
        collectionRate={summary.collectionRate12m}
        onRentPct={summary.onRentPct}
        rentPerDay={summary.rentPerDay}
        activeSites={summary.activeSites}
        onOpen={openTab}
      />
      <div ref={insights} className={styles.anchor}>
        <InsightTabs businessId={businessId} summary={summary} tab={tab} onTab={setTab} />
      </div>
    </div>
  );
}
