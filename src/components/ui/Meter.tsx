import styles from './Meter.module.css';

export type MeterTone = 'accent' | 'info' | 'warning' | 'danger' | 'muted';
export type MeterSegment = { value: number; tone: MeterTone; label: string };

const fmt = (n: number) => n.toLocaleString('en-IN');
const round1 = (n: number) => Math.round(n * 10) / 10;

export type MeterLegendItem = { tone: MeterTone; label: string; value?: number };

/** Swatch + label (+ value) list: a Meter's own legend, or one legend shared by many bars. */
export function MeterLegend({ items }: { items: MeterLegendItem[] }) {
  return (
    <ul className={styles.legend}>
      {items.map((s, i) => (
        <li key={i} className={styles.item}>
          <span className={`${styles.swatch} ${styles[`sw-${s.tone}`]}`} aria-hidden="true" />
          {s.label}
          {s.value !== undefined && (
            <>
              {' '}
              <span className="mono">{fmt(s.value)}</span>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

export function Meter({
  segments,
  hideLegend = false,
}: {
  segments: MeterSegment[];
  /** Drop the legend list (the bar keeps its aria-label) when labels sit elsewhere. */
  hideLegend?: boolean;
}) {
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  // A value below zero draws no bar; the legend and label still show it.
  const drawn = segments.map(s => ({ ...s, value: Math.max(0, s.value) }));
  const drawnTotal = drawn.reduce((sum, s) => sum + s.value, 0);
  const ariaLabel = segments.map(s => `${s.label} ${fmt(s.value)} of ${fmt(total)}`).join(', ');

  // Round each width once, then place every segment at the sum of the rounded widths
  // before it, and give the last one the remainder: no 0.1% gaps or overlaps.
  let offset = 0;
  const rects =
    drawnTotal > 0
      ? drawn.map((s, i) => {
          const x = offset;
          const width =
            i === drawn.length - 1
              ? Math.max(0, round1(100 - x))
              : round1((s.value / drawnTotal) * 100);
          offset = round1(offset + width);
          return (
            <rect
              key={i}
              className={styles[s.tone]}
              x={`${x}%`}
              y="0"
              width={`${width}%`}
              height="6"
            />
          );
        })
      : null;

  return (
    <div className={styles.meter}>
      <svg
        className={styles.bar}
        width="100%"
        height="6"
        role="img"
        aria-label={ariaLabel}
        preserveAspectRatio="none"
      >
        {rects}
      </svg>
      {!hideLegend && <MeterLegend items={segments} />}
    </div>
  );
}
