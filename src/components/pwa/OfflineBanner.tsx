/**
 * Toast shown while there is no network. API data is never cached, so nothing stale is shown
 * meanwhile. Dismissing hides it until the next time the network drops.
 */
import { useState } from 'react';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { ToastCard } from '../ui';

export function OfflineBanner() {
  const online = useOnlineStatus();
  const [dismissed, setDismissed] = useState(false);
  if (online && dismissed) setDismissed(false);
  if (online || dismissed) return null;
  return (
    <ToastCard tone="warning" onDismiss={() => setDismissed(true)}>
      {"You're offline — changes can't be saved until you're back online."}
    </ToastCard>
  );
}
