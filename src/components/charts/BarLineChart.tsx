import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Bucket, SeriesPoint } from '../../types';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { formatTick } from './chartFormat';
import { useChartTheme, type ChartTheme } from './chartTheme';
import { ChartFrame, type ChartSize } from './ChartFrame';
import { ChartTooltip } from './ChartTooltip';
import styles from './Chart.module.css';

/**
 * A series and its colour: `positive` (accent, money earned or kept), `negative` (danger, costs
 * and money out), `neutral` (muted, a reference such as billed), `info` (the default line).
 */
export type SeriesTone = 'positive' | 'negative' | 'neutral' | 'info';
export type SeriesSpec = { key: string; label: string; tone?: SeriesTone };

const toneColor = (theme: ChartTheme, tone: SeriesTone): string =>
  ({ positive: theme.accent, negative: theme.danger, neutral: theme.muted, info: theme.info })[
    tone
  ];

export type BarLineChartProps = {
  data: SeriesPoint[];
  bucket: Bucket;
  /** One or two bar series, side by side (first defaults to `positive`). */
  bars: SeriesSpec[];
  /** Line over the bars (defaults to `info`). */
  line: SeriesSpec;
  /** Axis labels (and the tooltip unless `tooltipFormat` is given). */
  format: (n: number) => string;
  /** Tooltip values, e.g. full amounts while the axis is compact. */
  tooltipFormat?: (n: number) => string;
  /** X-axis and tooltip label from a point's `t`, instead of its date (e.g. "FY 26-27") */
  tickFormat?: (t: string) => string;
  /** Fixed size instead of filling the wrapper (tests). */
  size?: ChartSize;
  /** Accessible name of the chart image: title plus headline, plain text. */
  ariaLabel: string;
};

/**
 * Bars (e.g. billed, or billed and costs) with a line (e.g. collected, or profit) over the same
 * axis; a zero line appears when any value is below zero. Load via React.lazy.
 */
export function BarLineChart({
  data,
  bucket,
  tickFormat,
  bars,
  line,
  format,
  tooltipFormat,
  size,
  ariaLabel,
}: BarLineChartProps) {
  const theme = useChartTheme();
  const touch = useMediaQuery('(hover: none)');
  const keys = [...bars.map(b => b.key), line.key];
  const belowZero = data.some(p => keys.some(k => Number(p[k]) < 0));
  return (
    <ChartFrame size={size} ariaLabel={ariaLabel}>
      <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} stroke={theme.grid} />
        <XAxis
          dataKey="t"
          tickFormatter={(t: string) => (tickFormat ? tickFormat(t) : formatTick(t, bucket))}
          stroke={theme.grid}
          tick={{ fill: theme.axis }}
          tickLine={false}
          minTickGap={16}
        />
        <YAxis
          width="auto"
          tickFormatter={(n: number) => format(n)}
          stroke={theme.grid}
          tick={{ fill: theme.axis }}
          tickLine={false}
          axisLine={false}
        />
        <Tooltip
          cursor={{ stroke: theme.axis }}
          position={touch ? { y: 0 } : undefined} // above the finger, not under it
          content={props => (
            <ChartTooltip
              {...props}
              bucket={bucket}
              format={tooltipFormat ?? format}
              labelFormat={tickFormat}
            />
          )}
        />
        <Legend
          verticalAlign="top"
          align="right"
          iconType="circle"
          iconSize={8}
          formatter={(value: string) => <span className={styles.legendText}>{value}</span>}
        />
        {belowZero && <ReferenceLine y={0} stroke={theme.axis} />}
        {bars.map(b => (
          <Bar
            key={b.key}
            dataKey={b.key}
            name={b.label}
            fill={toneColor(theme, b.tone ?? 'positive')}
            radius={[4, 4, 0, 0]}
            maxBarSize={bars.length > 1 ? 16 : 28}
            isAnimationActive={false}
          />
        ))}
        <Line
          dataKey={line.key}
          name={line.label}
          type="monotone"
          stroke={toneColor(theme, line.tone ?? 'info')}
          strokeWidth={2}
          // a lone point (or two) has no line to see: draw dots
          dot={data.length <= 3 ? { r: 3 } : false}
          activeDot={{ r: 4, stroke: theme.surface, strokeWidth: 2 }}
          isAnimationActive={false}
        />
      </ComposedChart>
    </ChartFrame>
  );
}

export default BarLineChart;
