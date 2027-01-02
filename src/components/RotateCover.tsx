/**
 * @fileoverview Covers the app while a phone is held sideways: the app is made for upright phones.
 * Only Android's installed app can lock rotation (manifest `orientation`); iPhones and browser tabs
 * have no lock. The app stays mounted underneath, so a half-filled form is still there on turning back.
 */
import { SIDEWAYS_PHONE_QUERY, useMediaQuery } from '../hooks/useMediaQuery';
import styles from './RotateCover.module.css';

export function RotateCover() {
  const sideways = useMediaQuery(SIDEWAYS_PHONE_QUERY);
  if (!sideways) return null;
  return (
    <div className={styles.cover} role="alert">
      <svg
        className={styles.phone}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="square"
        aria-hidden="true"
      >
        <rect x="6.5" y="2.5" width="11" height="19" />
        <path d="M10.5 18.5h3" />
      </svg>
      <p className={styles.title}>Turn your phone upright</p>
      <p className={styles.text}>Your work is still here.</p>
    </div>
  );
}
