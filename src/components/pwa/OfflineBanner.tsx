/** Shown while there is no network. API data is never cached, so nothing stale is shown meanwhile. */
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { Notice } from '../ui';
import styles from './OfflineBanner.module.css';

export function OfflineBanner() {
  const online = useOnlineStatus();
  if (online) return null;
  return (
    <Notice tone="warning" className={styles.banner}>
      {"You're offline — changes can't be saved until you're back online."}
    </Notice>
  );
}
