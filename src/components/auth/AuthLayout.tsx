import type { ReactNode } from 'react';
import { Brand } from '../ui';
import { FloatingPapers } from './FloatingPapers';
import styles from './AuthLayout.module.css';

interface AuthLayoutProps {
  title: string;
  children?: ReactNode;
  footer?: ReactNode;
}

/**
 * Sign in, register and password screens: the form over blurred drifting paper, and a night desk
 * photo (side view, lamp and notepad, Bill Pro Max on the monitor) fading into the page beside it. Always dark, whatever the app theme, to match billpromax.com.
 */
export function AuthLayout({ title, children, footer }: AuthLayoutProps) {
  return (
    <div className={styles.auth} data-theme="dark">
      <FloatingPapers />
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
      <div className={styles.art} aria-hidden="true">
        <picture>
          <source
            type="image/webp"
            srcSet="/img/signin-desk-1000.webp 1000w, /img/signin-desk-2000.webp 2000w"
            sizes="55vw"
          />
          <img
            className={styles.photo}
            src="/img/signin-desk-2000.jpg"
            srcSet="/img/signin-desk-1000.jpg 1000w, /img/signin-desk-2000.jpg 2000w"
            sizes="55vw"
            width={2000}
            height={1370}
            alt=""
            decoding="async"
          />
        </picture>
      </div>
    </div>
  );
}
