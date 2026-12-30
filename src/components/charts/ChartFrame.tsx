import { cloneElement, useRef, type ReactElement } from 'react';
import { ResponsiveContainer } from 'recharts';
import { useChartTouch } from './useChartTouch';
import styles from './Chart.module.css';

export type ChartSize = { width: number; height: number };

/**
 * Sizes a chart to its wrapper (fixed token-based height in CSS). `size` forces fixed
 * dimensions instead, which is how tests render a chart (jsdom has no layout). The frame is
 * one image to assistive tech, named by `ariaLabel` (chart title + headline, plain text). On
 * touch screens one finger slides along it to read values, also inside swipeable tabs.
 */
export function ChartFrame({
  size,
  ariaLabel,
  children,
}: {
  size?: ChartSize;
  ariaLabel: string;
  children: ReactElement<Partial<ChartSize>>;
}) {
  const frameRef = useRef<HTMLDivElement>(null);
  useChartTouch(frameRef);
  return (
    <div ref={frameRef} className={styles.frame} data-no-swipe role="img" aria-label={ariaLabel}>
      {size ? (
        cloneElement(children, size)
      ) : (
        <ResponsiveContainer width="100%" height="100%">
          {children}
        </ResponsiveContainer>
      )}
    </div>
  );
}
