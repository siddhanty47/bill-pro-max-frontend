import { Link } from 'react-router-dom';
import { ChartCard, TextLink } from '../../components/ui';
import { formatDate } from '../../utils/format';
import { ShortAmount } from './ShortAmount';
import type { ExpensesSummary } from '../../types';
import { monthChange } from './dashboardFormat';
import { ChangeText } from './ChangeText';
import styles from './Dashboard.module.css';

/**
 * This month's spending: purchases, salaries earned from attendance (only for roles that see
 * employees) and other payouts, against last month, then the latest purchases and payouts.
 */
export function ExpensesCard({ expenses }: { expenses: ExpensesSummary }) {
  const { purchases, payouts, salaries, total, lastMonthTotal, recent } = expenses;
  const { change } = monthChange({ value: total, previous: lastMonthTotal });
  const rows = [
    { key: 'purchases', label: 'Purchases', to: '/purchases', amount: purchases },
    ...(salaries !== undefined
      ? [
          {
            key: 'salaries',
            label: 'Salaries',
            to: '/team',
            amount: salaries,
            note: 'Earned from attendance',
          },
        ]
      : []),
    { key: 'payouts', label: 'Other payouts', to: '/payments', amount: payouts },
  ];
  return (
    <ChartCard
      title="Expenses"
      fitContent
      headline={
        <>
          <span className="mono">
            <ShortAmount value={total} />
          </span>{' '}
          this month
          {change && (
            <>
              {' · '}
              <ChangeText change={change} />
            </>
          )}
        </>
      }
    >
      <ul className={styles.expenseRows} aria-label="Expenses this month">
        {rows.map(row => (
          <li key={row.key} className={styles.expenseRow}>
            <span className={styles.expenseName}>
              <TextLink to={row.to}>{row.label}</TextLink>
              {row.note && <span className={styles.expenseNote}>{row.note}</span>}
            </span>
            <span className="mono">
              <ShortAmount value={row.amount} />
            </span>
          </li>
        ))}
      </ul>
      {recent.length > 0 && (
        <ul className={styles.expenseRecent} aria-label="Latest expenses">
          {recent.map(entry => (
            <li key={`${entry.kind}-${entry.id}`}>
              <Link
                className={styles.expenseEntry}
                to={entry.kind === 'purchase' ? `/purchases/${entry.id}` : `/payments/${entry.id}`}
              >
                <span className={styles.expenseDate}>{formatDate(entry.date)}</span>
                <span className={styles.expenseParty}>
                  {entry.partyName}
                  {entry.reference && <span className={styles.expenseNote}>{entry.reference}</span>}
                </span>
                <span className="mono">
                  <ShortAmount value={entry.amount} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </ChartCard>
  );
}
