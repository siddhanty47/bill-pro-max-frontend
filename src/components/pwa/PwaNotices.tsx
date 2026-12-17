/** Fixed stack under the header for installed-app notices (update bar, offline banner). */
import { UpdatePrompt } from './UpdatePrompt';
import styles from './PwaNotices.module.css';

export function PwaNotices() {
  return (
    <div role="region" aria-label="App status" className={styles.stack}>
      <UpdatePrompt />
    </div>
  );
}
