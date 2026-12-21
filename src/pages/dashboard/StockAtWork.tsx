import { ChartCard, TextLink } from '../../components/ui';
import { formatMoneyCompact } from '../../utils/format';
import { clampPct, fmtCount } from './dashboardFormat';
import { UtilizationTrend } from './DashboardCharts';
import styles from './Dashboard.module.css';

/** How much of the stock is out earning rent, what it earns a day and at how many sites. */
export function StockAtWork({
  businessId,
  onRentPct,
  rentPerDay,
  activeSites,
}: {
  businessId: string;
  onRentPct: number;
  rentPerDay?: number;
  activeSites?: number;
}) {
  const parts = [
    `${Math.round(clampPct(onRentPct))}% on rent`,
    rentPerDay !== undefined ? `${formatMoneyCompact(rentPerDay)} rent a day` : '',
    activeSites !== undefined
      ? `${fmtCount(activeSites)} active ${activeSites === 1 ? 'site' : 'sites'}`
      : '',
  ].filter(Boolean);
  return (
    <ChartCard
      title="Stock at work"
      collapsible={{ id: 'stock' }}
      fitContent
      headline={parts.join(' · ')}
      actions={<TextLink to="/inventory">All stock →</TextLink>}
    >
      <div className={styles.sectionBody}>
        <UtilizationTrend businessId={businessId} />
      </div>
    </ChartCard>
  );
}
