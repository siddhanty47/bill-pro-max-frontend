import { useEffect, useState } from 'react';
import { Button, GoogleIcon } from '../ui';
import styles from './AuthForm.module.css';

/**
 * "Continue with Google". Stays busy after a successful start, because the browser is then
 * leaving for Google; free again if the start failed or the user comes back with Back.
 */
export function GoogleSignInButton({ onStart }: { onStart: () => Promise<boolean> }) {
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const back = (e: PageTransitionEvent) => {
      if (e.persisted) setLeaving(false);
    };
    window.addEventListener('pageshow', back);
    return () => window.removeEventListener('pageshow', back);
  }, []);

  const start = async () => {
    setLeaving(true);
    if (!(await onStart())) setLeaving(false);
  };

  return (
    <Button size="lg" className={styles.full} loading={leaving} onClick={() => void start()}>
      <GoogleIcon />
      Continue with Google
    </Button>
  );
}
