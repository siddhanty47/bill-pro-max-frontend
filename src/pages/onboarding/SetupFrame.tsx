/**
 * @file The frame of the full-page setup screens (outside the app shell). Phones: a bar with back,
 * the coins filling up and Skip. Computer: a green panel with the steps beside the page.
 */
import type { ReactNode } from 'react';
import { Brand, Button, CoinProgress, IconButton, Steps } from '../../components/ui';
import { SETUP_STEPS } from './steps';
import styles from './SetupFrame.module.css';

export type SetupFrameProps = {
  title: string;
  /** One short line under the title */
  hint?: ReactNode;
  /** Index in `SETUP_STEPS`; leave out on screens that are not a step */
  step?: number;
  onBack?: () => void;
  onSkip?: () => void;
  /** The screen's buttons, kept at the bottom */
  footer?: ReactNode;
  /** Top right on screens that are not a step, e.g. Log out */
  corner?: ReactNode;
  /** More room, for a screen with something beside the form */
  wide?: boolean;
  children?: ReactNode;
};

export function SetupFrame({
  title,
  hint,
  step,
  onBack,
  onSkip,
  footer,
  corner,
  wide,
  children,
}: SetupFrameProps) {
  const inSteps = step !== undefined;
  return (
    <div className={styles.screen}>
      <aside className={styles.side} data-theme="dark">
        <Brand />
        {inSteps && (
          <div className={styles.sideSteps}>
            <Steps steps={SETUP_STEPS} current={step} label="Setup steps" />
          </div>
        )}
      </aside>
      <div className={styles.page}>
        <header className={styles.bar}>
          {onBack && <IconButton icon="chevron-left" label="Back" onClick={onBack} />}
          {inSteps ? (
            <>
              <CoinProgress
                value={step + 1}
                max={SETUP_STEPS.length + 1}
                label="Setup progress"
                className={styles.coins}
              />
              <span className={styles.count}>
                Step {step + 1} of {SETUP_STEPS.length}
              </span>
            </>
          ) : (
            <span className={styles.barBrand}>{!onBack && <Brand />}</span>
          )}
          <span className={styles.corner}>
            {onSkip ? (
              <Button variant="ghost" onClick={onSkip}>
                Skip
              </Button>
            ) : (
              corner
            )}
          </span>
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
    </div>
  );
}
