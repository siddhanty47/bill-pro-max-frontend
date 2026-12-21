/**
 * Top of the Payments page: this financial year's money received, paid out and the net, then a
 * small bar with this month against last month. Both come from the same completed payments, so
 * "paid out" means one thing (every payment out, purchase payments included). The month bar is
 * left out when this and last month had none.
 */
import { FitAmount, SummaryStrip } from '../../components/ui';
import { signTone } from '../../components/ui/status';
import { formatMoney } from '../../utils/format';
import { monthChange } from '../dashboard/dashboardFormat';
import { ChangeText } from '../dashboard/ChangeText';
import type { Payment, Trend } from '../../types';
import { fyTotals, monthTotals } from './fyTotals';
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

export function PaymentsSummary({ payments }: { payments: Payment[] }) {
  const { received, paidOut, net } = fyTotals(payments);
  const month = monthTotals(payments);
  const any = (t: Trend) => t.value !== 0 || t.previous !== 0;
  const showMonth = any(month.received) || any(month.paidOut);

  return (
    <div className={styles.wrap}>
      <SummaryStrip
        aria-label="Payments this financial year"
        items={[
          {
            label: 'Received this FY',
            value: <FitAmount value={received} />,
            mono: true,
            tone: 'positive',
          },
          {
            label: 'Paid out this FY',
            value: <FitAmount value={paidOut} />,
            mono: true,
            tone: 'negative',
          },
          {
            label: 'Net profit / loss',
            value: <FitAmount value={net} />,
            mono: true,
            tone: signTone(net),
          },
        ]}
      />
      {showMonth && (
        <section className={styles.month} aria-label="This month">
          <span className={styles.heading}>This month</span>
          <MonthFigure label="Received" trend={month.received} />
          <MonthFigure label="Paid out" trend={month.paidOut} moreIsWorse />
        </section>
      )}
    </div>
  );
}
