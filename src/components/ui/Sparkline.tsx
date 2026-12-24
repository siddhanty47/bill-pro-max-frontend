import { useId } from 'react';
import styles from './Sparkline.module.css';

export type SparklineTone = 'accent' | 'danger' | 'info';

const W = 100;
const H = 32;
const PAD = 2;

const round = (n: number) => Number(n.toFixed(2));

/** y of `v` in a box `h` tall: the highest value at `pad`, the lowest at `h - pad`. */
function scaleY(values: number[], h: number, pad: number) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  return (v: number) => (max === min ? h / 2 : pad + ((max - v) / (max - min)) * (h - 2 * pad));
}

/** SVG path through `values`, spread evenly over `w`; one point draws a flat line. */
export function sparkPath(values: number[], w: number, h: number, pad: number): string {
  if (values.length === 0) return '';
  const y = scaleY(values, h, pad);
  const pts = values.length === 1 ? [values[0], values[0]] : values;
  return pts
    .map((v, i) => `${i ? 'L' : 'M'}${round((i / (pts.length - 1)) * w)},${round(y(v))}`)
    .join(' ');
}

/**
 * A small trend line with a soft fill under it, no axes: the shape of a series beside a headline
 * number. One `role="img"` named by `label` (say what it shows, e.g. "Profit, last 12 months").
 * Fills the width of its box; `className` sets the height (placement only). A series that
 * crosses zero gets a faint zero line. Nothing renders with fewer than two values.
 */
export function Sparkline({
  values,
  label,
  tone = 'accent',
  className,
}: {
  values: number[];
  label: string;
  tone?: SparklineTone;
  className?: string;
}) {
  const gradient = `spark-${useId().replace(/:/g, '')}`;
  if (values.length < 2) return null;
  const line = sparkPath(values, W, H, PAD);
  const crosses = Math.min(...values) < 0 && Math.max(...values) > 0;
  const zeroY = crosses ? round(scaleY(values, H, PAD)(0)) : 0;
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      className={[styles.spark, styles[tone], className ?? ''].filter(Boolean).join(' ')}
    >
      <defs>
        <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" className={styles.stopTop} />
          <stop offset="100%" className={styles.stopBottom} />
        </linearGradient>
      </defs>
      {crosses && <line className={styles.zero} x1="0" x2={W} y1={zeroY} y2={zeroY} />}
      <path className={styles.area} d={`${line} L${W},${H} L0,${H} Z`} fill={`url(#${gradient})`} />
      <path className={styles.line} d={line} />
    </svg>
  );
}
