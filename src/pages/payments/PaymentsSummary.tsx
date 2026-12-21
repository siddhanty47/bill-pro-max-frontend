/**
 * Top of the Payments page: this financial year's money received, paid out and the net, then a
 * small bar with this month against last month (the dashboard's figures, so both screens agree).
 * The month bar is left out when the dashboard sends no payment figures.
 */
import { useGetDashboardSummaryQuery } from '../../api/dashboardApi';
import { SummaryStrip } from '../../components/ui';
import { signTone } from '../../components/ui/status';
import { formatMoney } from '../../utils/format';
import { monthChange } from '../dashboard/dashboardFormat';
import { ChangeText } from '../dashboard/ChangeText';
import type { Payment, Trend } from '../../types';
import { fyTotals } from './fyTotals';
import styles from './PaymentsSummary.module.css';

const FLIP = { positive: 'negative', negative: 'positive' } as const;

function MonthFigure({
  label,
  trend,
  moreIsWorse = false,
}: {
  label: string;
  trend: Trend;
  moreIsWorse?: boolean;
}) {
  const { change, tone } = monthChange(trend);
  const shownTone = tone && moreIsWorse ? FLIP[tone] : tone;
  return (
    <span className={styles.figure}>
      <span className={styles.label}>{label}</span>
      <span className="mono">{formatMoney(trend.value)}</span>
      {change && (
        <span className={styles.change} data-tone={shownTone ?? 'none'}>
          <ChangeText change={change} />
        </span>
      )}
    </span>
  );
}

export function PaymentsSummary({
  businessId,
  payments,
}: {
  businessId: string;
  payments: Payment[];
}) {
  const { data: summary } = useGetDashboardSummaryQuery(businessId, { skip: !businessId });
  const { received, paidOut, net } = fyTotals(payments);
  const collected = summary?.collectedThisMonth;
  const paid = summary?.paidOutThisMonth;

  return (
    <div className={styles.wrap}>
      <SummaryStrip
        aria-label="Payments this financial year"
        items={[
          { label: 'Received this FY', value: formatMoney(received), mono: true, tone: 'positive' },
          { label: 'Paid out this FY', value: formatMoney(paidOut), mono: true, tone: 'negative' },
          { label: 'Net profit / loss', value: formatMoney(net), mono: true, tone: signTone(net) },
        ]}
      />
      {(collected || paid) && (
        <section className={styles.month} aria-label="This month">
          <span className={styles.heading}>This month</span>
          {collected && <MonthFigure label="Received" trend={collected} />}
          {paid && <MonthFigure label="Paid out" trend={paid} moreIsWorse />}
        </section>
      )}
    </div>
  );
}
