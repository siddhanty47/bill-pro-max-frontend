import { FitAmount, StatCard } from '../../components/ui';
import { signTone } from '../../components/ui/status';
import type { Account } from '../../types';
import styles from './AccountBalances.module.css';

/** One tile per money account with its running balance */
export function AccountBalances({ accounts }: { accounts: Account[] }) {
  if (accounts.length === 0) return null;
  return (
    <section aria-label="Balance" className={styles.strip}>
      {accounts.map(a => (
        <StatCard
          key={a._id}
          compact
          label={a.name}
          value={<FitAmount value={a.balance ?? 0} />}
          valueTone={(a.balance ?? 0) < 0 ? signTone(a.balance ?? 0) : undefined}
          note={a.kind === 'cash' ? 'Cash' : 'Bank'}
        />
      ))}
    </section>
  );
}
