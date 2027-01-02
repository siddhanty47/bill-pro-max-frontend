/**
 * @file Look around: four short stops with a ring around the real button. Opened by a link to
 * `/?look=1`, never by itself. Ends with Done, Close, Esc, or by using the app.
 */
import { useEffect, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { Button } from '../ui';
import { DESKTOP_STOPS, PHONE_STOPS } from './stops';
import styles from './LookAround.module.css';

export function LookAround({ phone }: { phone: boolean }) {
  const { pathname } = useLocation();
  const [params, setParams] = useSearchParams();
  const [at, setAt] = useState<number>();
  const asked = params.has('look');

  if (asked && at === undefined) setAt(0);

  // The marker leaves the address at once, so Back never starts it again
  useEffect(() => {
    if (!asked) return;
    setParams(
      prev => {
        const next = new URLSearchParams(prev);
        next.delete('look');
        return next;
      },
      { replace: true }
    );
  }, [asked, setParams]);

  // Opening a page or a panel means the person goes on by themselves
  if (at !== undefined && !asked && (pathname !== '/' || params.has('panel'))) setAt(undefined);

  if (at === undefined) return null;
  return <Stops phone={phone} at={at} onGo={setAt} />;
}

function Stops({
  phone,
  at,
  onGo,
}: {
  phone: boolean;
  at: number;
  onGo: (at: number | undefined) => void;
}) {
  const stops = phone ? PHONE_STOPS : DESKTOP_STOPS;
  const { id, title, text } = stops[at];
  const last = at === stops.length - 1;
  const card = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.body.setAttribute('data-looking-at', id);
    return () => document.body.removeAttribute('data-looking-at');
  }, [id]);

  // The card takes the focus, so a screen reader reads it and Esc works
  useEffect(() => {
    card.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onGo(undefined);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onGo]);

  return (
    <div ref={card} role="dialog" aria-label="Look around" tabIndex={-1} className={styles.card}>
      <div aria-live="polite">
        <p className={styles.step}>
          {at + 1} of {stops.length}
        </p>
        <p className={styles.title}>{title}</p>
        <p className={styles.text}>{text}</p>
      </div>
      <div className={styles.buttons}>
        {last ? (
          <Button variant="primary" onClick={() => onGo(undefined)}>
            Done
          </Button>
        ) : (
          <>
            <Button variant="ghost" onClick={() => onGo(undefined)}>
              Close
            </Button>
            <Button variant="primary" onClick={() => onGo(at + 1)}>
              Next
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
