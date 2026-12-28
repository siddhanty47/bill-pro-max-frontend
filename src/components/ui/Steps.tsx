import { Icon } from './Icon';
import styles from './Steps.module.css';

export type StepsProps = {
  /** One or two words each, in order */
  steps: string[];
  /** Index of the current step; `steps.length` when all are done */
  current: number;
  /** Accessible name, e.g. "Scan progress" */
  label: string;
  className?: string;
};

/** The steps of a short flow: done ones ticked, the current one in the accent. */
export function Steps({ steps, current, label, className }: StepsProps) {
  return (
    <ol className={[styles.steps, className ?? ''].filter(Boolean).join(' ')} aria-label={label}>
      {steps.map((step, i) => {
        const state = i < current ? 'done' : i === current ? 'now' : 'todo';
        return (
          <li
            key={step}
            className={`${styles.step} ${styles[state]}`}
            aria-current={state === 'now' ? 'step' : undefined}
          >
            <span className={styles.name}>
              <span className={styles.mark}>
                {state === 'done' ? <Icon name="check" size={14} /> : i + 1}
              </span>
              {step}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
