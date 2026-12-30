import { CoinLoader } from './ui';
import styles from './AppLoading.module.css';

/**
 * The app is opening: the logo, rolling, until we know who is signed in. `index.html` draws the
 * same logo in the same place while the app's code loads, so nothing jumps between the two.
 */
export function AppLoading() {
  return (
    <div className={styles.screen} role="status" aria-label="Opening Bill Pro Max">
      <CoinLoader size="xl" />
      <span className={styles.name}>Bill Pro Max</span>
    </div>
  );
}
