import type { ReactNode } from 'react';
import { Brand } from '../ui';
import { DeviceMorph } from './DeviceMorph/DeviceMorph';
import styles from './AuthLayout.module.css';

interface AuthLayoutProps {
  title: string;
  children?: ReactNode;
  footer?: ReactNode;
}

/**
 * Sign in, register and password screens: the form, and beside it a deep green panel (as on
 * billpromax.com) where a phone showing Bill Pro Max turns into a desktop monitor (DeviceMorph).
 */
export function AuthLayout({ title, children, footer }: AuthLayoutProps) {
  return (
    <div className={styles.auth}>
      <div className={styles.formSide}>
        <Brand />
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
