import { ChartCard, ChartExample, MeterList, TextLink } from '../../components/ui';
import { formatMoneyCompact } from '../../utils/format';
import type { StockReturn, TopItem } from '../../types';
import { clampPct, fmtCount, stockReturnText } from './dashboardFormat';
import { UtilizationTrend } from './DashboardCharts';
import { ShortAmount } from './ShortAmount';
import styles from './Dashboard.module.css';

/**
 * How much of the stock is out earning rent, what it earns a day and at how many sites, what it
 * earns a year on its cost, and the items that earned most in the last 12 months.
 */
export function StockAtWork({
  businessId,
  onRentPct,
  rentPerDay,
  activeSites,
  stockReturn,
  topItems,
}: {
  businessId: string;
  onRentPct: number;
  rentPerDay?: number;
  activeSites?: number;
  stockReturn?: StockReturn | null;
  topItems?: TopItem[];
}) {
  const earns = stockReturn ? stockReturnText(stockReturn) : undefined;
  const parts = [
    `${Math.round(clampPct(onRentPct))}% on rent`,
    earns ? `earns ${earns.pct}% of cost a year` : '',
    rentPerDay !== undefined ? `${formatMoneyCompact(rentPerDay)} rent a day` : '',
    activeSites !== undefined
      ? `${fmtCount(activeSites)} active ${activeSites === 1 ? 'site' : 'sites'}`
      : '',
  ].filter(Boolean);
  // Bars share all rent billed when it is known, else the listed items'
  const totalRent =
    stockReturn?.rent12m ?? (topItems ?? []).reduce((n, item) => n + item.rent12m, 0);
  return (
    <ChartCard
      title="Stock at work"
      fitContent
      headline={parts.join(' · ')}
      actions={<TextLink to="/inventory">All stock →</TextLink>}
    >
      <div className={styles.split}>
        <div className={styles.sectionBody}>
          {earns && (
            <p className={styles.sectionLine}>
              Stock earns {earns.pct}% of its cost a year
              {earns.payback && ` · ${earns.payback}`}
            </p>
          )}
          {topItems && (
            <div className={styles.innerChart}>
              <h3 className={styles.innerTitle}>Top earning items · last 12 months</h3>
              <MeterList
                aria-label="Top earning items"
                empty={
                  <ChartExample
                    shape="rows"
                    what="The items that earned the most rent."
                    when="Counted from bills of the last 12 months."
                  />
                }
                rows={topItems.map(item => ({
                  key: item.itemId,
                  label: <TextLink to={`/inventory/${item.itemId}`}>{item.name}</TextLink>,
                  detail: (
                    <span className="mono">
                      <ShortAmount value={item.rent12m} />
                    </span>
                  ),
                  segments: [
                    { value: item.rent12m, tone: 'accent', label: item.name },
                    {
                      value: Math.max(0, totalRent - item.rent12m),
                      tone: 'muted',
                      label: 'Other rent',
                    },
                  ],
                }))}
              />
            </div>
          )}
        </div>
        <UtilizationTrend businessId={businessId} />
      </div>
    </ChartCard>
  );
}
