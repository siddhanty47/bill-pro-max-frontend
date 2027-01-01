import { ChartCard, ChartExample, MeterList, TextLink } from '../../components/ui';
import type { IncomeSplit, SpendingLastMonth } from '../../types';
import { ShortAmount } from './ShortAmount';
import styles from './Dashboard.module.css';

/**
 * Where the last 12 months of billing came from (rent, transport, damage & loss, before tax), and
 * what last month's spending went on (without GST). Each half shows when the role can read it.
 */
export function IncomeAndSpending({
  monthLabel,
  incomeSplit,
  spending,
}: {
  /** Last month's short name, e.g. "Nov" */
  monthLabel: string;
  incomeSplit?: IncomeSplit;
  spending?: SpendingLastMonth;
}) {
  const income = incomeSplit
    ? [
        { key: 'rent', label: 'Rent', amount: incomeSplit.rent },
        { key: 'transport', label: 'Transport', amount: incomeSplit.transport },
        { key: 'damage', label: 'Damage & loss', amount: incomeSplit.damage },
      ]
    : [];
  const billed = income.reduce((n, r) => n + r.amount, 0);
  const spent = spending
    ? [
        ...(spending.salaries !== undefined
          ? [
              {
                key: 'salaries',
                label: 'Salaries',
                to: '/team',
                amount: spending.salaries,
                note: 'Earned from attendance',
              },
            ]
          : []),
        { key: 'payouts', label: 'Other payouts', to: '/transactions', amount: spending.payouts },
        {
          key: 'entries',
          label: 'Expenses',
          to: '/transactions',
          amount: spending.entries ?? 0,
        },
        {
          key: 'stock',
          label: 'New stock',
          to: '/purchases',
          amount: spending.stock,
          note: 'Counted in profit over 10 years',
        },
      ]
    : [];
  const spentTotal = spent.reduce((n, r) => n + r.amount, 0);
  return (
    <ChartCard
      title="Income and spending"
      fitContent
      headline={
        <>
          {incomeSplit && (
            <>
              <span className="mono">
                <ShortAmount value={billed} />
              </span>{' '}
              billed in the last 12 months
            </>
          )}
          {incomeSplit && spending && ' · '}
          {spending && (
            <>
              <span className="mono">
                <ShortAmount value={spentTotal} />
              </span>{' '}
              spent in {monthLabel}
            </>
          )}
        </>
      }
    >
      <div className={styles.sectionBody}>
        {incomeSplit && (
          <div className={styles.innerChart}>
            <h3 className={styles.innerTitle}>Income · last 12 months, before tax</h3>
            <MeterList
              aria-label="Income, last 12 months"
              empty={
                <ChartExample
                  shape="rows"
                  what="Your billing split into rent, transport and damage."
                  when="Counted from bills of the last 12 months."
                />
              }
              rows={
                billed > 0
                  ? income.map(r => ({
                      key: r.key,
                      label: r.label,
                      detail: (
                        <>
                          <span className="mono">
                            <ShortAmount value={r.amount} />
                          </span>{' '}
                          <span className={styles.sectionNote}>
                            {Math.round((r.amount / billed) * 100)}%
                          </span>
                        </>
                      ),
                      segments: [
                        { value: r.amount, tone: 'accent', label: r.label },
                        { value: billed - r.amount, tone: 'muted', label: 'Other income' },
                      ],
                    }))
                  : []
              }
            />
          </div>
        )}
        {spending && (
          <div className={styles.innerChart}>
            <h3 className={styles.innerTitle}>Spending · {monthLabel}, without GST</h3>
            <ul className={styles.expenseRows} aria-label={`Spending, ${monthLabel}`}>
              {spent.map(row => (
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
          </div>
        )}
      </div>
    </ChartCard>
  );
}
