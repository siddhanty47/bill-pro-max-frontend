/**
 * @file Sends the sign-up confirmation link again, at most once a minute (Supabase's own limit).
 */
import { useEffect, useState } from 'react';
import { resendConfirmation } from '../../api/authApi';
import { Button, Notice } from '../ui';
import styles from './AuthForm.module.css';

const WAIT_MS = 60_000;

export function ResendConfirmation({ email }: { email: string }) {
  const [state, setState] = useState<'ready' | 'sending' | 'sent'>('ready');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (state !== 'sent') return;
    const timer = setTimeout(() => setState('ready'), WAIT_MS);
    return () => clearTimeout(timer);
  }, [state]);

  const send = async () => {
    setError(null);
    setState('sending');
    try {
      await resendConfirmation(email);
      setState('sent');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send the email. Try again.');
      setState('ready');
    }
  };

  return (
    <>
      {state === 'sent' && (
        <Notice tone="success">
          Sent. Check your spam folder too. You can send again in a minute.
        </Notice>
      )}
      {error && <Notice tone="danger">{error}</Notice>}
      <Button
        size="lg"
        type="button"
        onClick={send}
        loading={state === 'sending'}
        disabled={state !== 'ready'}
        className={styles.full}
      >
        Send again
      </Button>
    </>
  );
}
