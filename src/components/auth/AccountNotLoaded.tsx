/**
 * @file Shown instead of the app when the user is signed in but the backend did not return their
 * account (`api/syncUser`).
 */
import { useState } from 'react';
import { useDispatch } from 'react-redux';
import { getSession } from '../../api/authApi';
import { syncUser } from '../../api/syncUser';
import { useAuth } from '../../hooks/useAuth';
import { Button, Notice } from '../ui';
import { AuthLayout } from './AuthLayout';
import styles from './AuthForm.module.css';

export function AccountNotLoaded() {
  const dispatch = useDispatch();
  const { token, logout } = useAuth();
  const [trying, setTrying] = useState(false);

  const retry = async () => {
    setTrying(true);
    // The session may have been renewed since; when this works, the app replaces this screen
    const session = await getSession().catch(() => null);
    const loaded = await syncUser(dispatch, session?.access_token ?? token ?? '');
    if (!loaded) setTrying(false);
  };

  return (
    <AuthLayout title="Your account did not load">
      <div className={styles.form}>
        <Notice tone="warning">
          You are signed in, but we could not open your account. Check your internet and try again.
        </Notice>
        <Button
          size="lg"
          variant="primary"
          onClick={() => void retry()}
          loading={trying}
          className={styles.full}
        >
          Try again
        </Button>
        <Button size="lg" onClick={() => void logout()} disabled={trying} className={styles.full}>
          Log out
        </Button>
      </div>
    </AuthLayout>
  );
}
