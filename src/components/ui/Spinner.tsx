/** Loading a page, window or section: the rolling coins over a status message. */
import { CoinLoader } from './CoinLoader';
import styles from './Spinner.module.css';

/**
 * `message=""` drops the visible line (when a heading beside it already says
 * what is loading); the status region is then named "Loading".
 */
export function Spinner({ message = 'Loading…' }: { message?: string }) {
  return (
    <div className={styles.container} role="status" aria-label={message ? undefined : 'Loading'}>
      <CoinLoader size="lg" className={styles.coins} />
      {message && <p>{message}</p>}
    </div>
  );
}
