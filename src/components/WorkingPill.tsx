/**
 * The safety net for feedback: something is being saved or downloaded, and nothing on screen says
 * so (a menu item such as "Download PDF" closes its menu and has no button left to show it).
 * Reads every pending request from the API store, so a new action is covered without any code.
 */
import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import type { RootState } from '../store';
import { CoinLoader } from './ui';
import styles from './WorkingPill.module.css';

/** Long enough that quick work, and a button about to show its own coins, stay quiet. */
const WAIT_MS = 400;

/** Nobody waits for these, or their own screen shows them. */
const QUIET = /^(preview|mark(All)?AsRead)|Assistant/;

const DOING: [RegExp, string][] = [
  [/^download/, 'Preparing file…'],
  [/^(delete|remove)/, 'Deleting…'],
  [/^(send|resend)/, 'Sending…'],
];

/** The endpoint someone is waiting for, or null. */
function waitingFor({ api }: RootState): string | null {
  const asked = [
    ...Object.values(api.mutations),
    ...Object.values(api.queries).filter(q => q?.endpointName?.startsWith('download')),
  ];
  const pending = asked.find(r => r?.status === 'pending' && !QUIET.test(r.endpointName ?? ''));
  return pending?.endpointName ?? null;
}

/** A button already shows this work. */
const shownByButton = () =>
  [...document.querySelectorAll<HTMLElement>('button[aria-busy="true"], a[aria-busy="true"]')].some(
    el => el.checkVisibility?.() ?? true
  );

export function WorkingPill() {
  const endpoint = useSelector(waitingFor);
  const [shown, setShown] = useState<string | null>(null);
  if (!endpoint && shown) setShown(null);

  useEffect(() => {
    if (!endpoint) return;
    const timer = setTimeout(() => {
      if (shownByButton()) return;
      setShown(DOING.find(([name]) => name.test(endpoint))?.[1] ?? 'Saving…');
    }, WAIT_MS);
    return () => clearTimeout(timer);
  }, [endpoint]);

  if (!shown) return null;
  return (
    <div className={styles.pill} role="status">
      <CoinLoader />
      {shown}
    </div>
  );
}
