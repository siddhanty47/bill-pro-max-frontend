import styles from './ChartExample.module.css';

export type ChartExampleProps = {
  /** What the drawing looks like: the chart that will be here */
  shape: 'bars' | 'line' | 'rows';
  /** What it will show */
  what: string;
  /** What makes it appear. Must also be true for an old business with an empty period */
  when: string;
};

const BARS = [26, 40, 34, 52, 46, 64];
const ROWS = [180, 130, 90];

/** In place of a chart without data: a dashed example, what it will show and what starts it. */
export function ChartExample({ shape, what, when }: ChartExampleProps) {
  return (
    <div className={styles.example}>
      <svg className={styles.drawing} viewBox="0 0 240 80" aria-hidden="true">
        {shape === 'bars' &&
          BARS.map((h, i) => (
            <rect key={i} x={12 + i * 38} y={76 - h} width={22} height={h} rx={4} />
          ))}
        {shape === 'line' && <path d="M8 62 C40 58 52 40 84 44 S136 30 160 34 204 14 232 12" />}
        {shape === 'rows' &&
          ROWS.map((w, i) => <rect key={i} x={12} y={8 + i * 24} width={w} height={14} rx={7} />)}
      </svg>
      <p className={styles.what}>{what}</p>
      <p className={styles.when}>{when}</p>
    </div>
  );
}
