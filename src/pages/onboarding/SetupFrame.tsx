/** @file The frame of the full-page first screens (outside the app shell): everything in the middle. */
import type { ReactNode } from 'react';
import { Brand, IconButton } from '../../components/ui';
import styles from './SetupFrame.module.css';

export type SetupFrameProps = {
  title: string;
  /** One short line under the title */
  hint?: ReactNode;
  onBack?: () => void;
  /** The screen's buttons, kept at the bottom on phones */
  footer?: ReactNode;
  /** Top right, e.g. Log out */
  corner?: ReactNode;
  /** More room, for a screen with something beside the form */
  wide?: boolean;
  children?: ReactNode;
};

export function SetupFrame({
  title,
  hint,
  onBack,
  footer,
  corner,
  wide,
  children,
}: SetupFrameProps) {
  return (
    <div className={styles.screen}>
      <header className={styles.bar}>
        {onBack ? <IconButton icon="chevron-left" label="Back" onClick={onBack} /> : <Brand />}
        <span className={styles.corner}>{corner}</span>
      </header>
      <main className={wide ? `${styles.main} ${styles.wide}` : styles.main}>
        <div className={styles.heading}>
          <h1 className={styles.title}>{title}</h1>
          {hint && <p className={styles.hint}>{hint}</p>}
        </div>
        {children}
        {footer && <div className={styles.footer}>{footer}</div>}
      </main>
    </div>
  );
}
