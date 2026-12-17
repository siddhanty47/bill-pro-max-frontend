/**
 * "New version available" bar for the installed app (docs/features/pwa.md).
 * The service worker is registered in prompt mode: a new deploy waits until the user taps
 * Reload, so a half-filled form is never wiped by an automatic reload. Checks for a new
 * version when the app comes back into view and every hour while it stays open.
 */
import { useEffect, useRef } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { Button, Notice } from '../ui';
import styles from './UpdatePrompt.module.css';

const UPDATE_CHECK_MS = 60 * 60 * 1000;

export function UpdatePrompt() {
  const cleanupRef = useRef<(() => void) | null>(null);

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      cleanupRef.current?.();
      const check = () => void registration.update();
      const onVisible = () => {
        if (document.visibilityState === 'visible') check();
      };
      const timer = setInterval(check, UPDATE_CHECK_MS);
      document.addEventListener('visibilitychange', onVisible);
      cleanupRef.current = () => {
        clearInterval(timer);
        document.removeEventListener('visibilitychange', onVisible);
      };
    },
  });

  useEffect(() => () => cleanupRef.current?.(), []);

  if (!needRefresh) return null;

  return (
    <Notice tone="info" title="New version available" className={styles.bar}>
      <div className={styles.actions}>
        <Button variant="primary" size="sm" onClick={() => void updateServiceWorker(true)}>
          Reload
        </Button>
        <Button variant="ghost" size="sm" onClick={() => setNeedRefresh(false)}>
          Later
        </Button>
      </div>
    </Notice>
  );
}
