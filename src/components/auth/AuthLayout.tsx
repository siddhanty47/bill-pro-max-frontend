import type { ReactNode } from 'react';
import { Brand } from '../ui';
import { FloatingPapers } from './FloatingPapers';
import { DeviceMorph } from './DeviceMorph/DeviceMorph';
import styles from './AuthLayout.module.css';

/** billpromax.com; override per environment with VITE_LANDING_URL. */
const LANDING_URL = import.meta.env.VITE_LANDING_URL || 'https://billpromax.com';

interface AuthLayoutProps {
  title: string;
  children?: ReactNode;
  footer?: ReactNode;
}

/**
 * Sign in, register and password screens: the form over blurred drifting paper, and beside it a phone
 * that turns into a desktop monitor, both showing Bill Pro Max (DeviceMorph). Always dark, whatever the app theme, to match billpromax.com.
 */
export function AuthLayout({ title, children, footer }: AuthLayoutProps) {
  return (
    <div className={styles.auth} data-theme="dark">
      <FloatingPapers />
      <div className={styles.formSide}>
        <a href={LANDING_URL} className={styles.home} aria-label="Bill Pro Max home">
          <Brand />
        </a>
        <div className={styles.formWrap}>
          <div className={styles.form}>
            <h1 className={styles.title}>{title}</h1>
            {children}
            {footer && <div className={styles.footer}>{footer}</div>}
          </div>
        </div>
      </div>
      <div className={styles.art}>
        <DeviceMorph />
      </div>
    </div>
  );
}
