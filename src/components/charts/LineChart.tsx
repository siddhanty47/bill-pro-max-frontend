import {
  CartesianGrid,
  Line,
  LineChart as RechartsLineChart,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Bucket, SeriesPoint } from '../../types';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { formatTick } from './chartFormat';
import { useChartTheme } from './chartTheme';
import { ChartFrame, type ChartSize } from './ChartFrame';
import { ChartTooltip } from './ChartTooltip';
import type { SeriesSpec } from './BarLineChart';

export type LineChartProps = {
  data: SeriesPoint[];
  bucket: Bucket;
  y: SeriesSpec;
  /** A dashed level with its label, e.g. the average */
  reference?: { y: number; label: string };
  /** Fixed y range, e.g. [0, 100] for a percentage. */
  domain?: [number, number];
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

/** A single line over time (utilization, steel index). Load via React.lazy. */
export function LineChart({
  data,
  bucket,
  tickFormat,
  y,
  reference,
  domain,
  format,
  tooltipFormat,
  size,
  ariaLabel,
}: LineChartProps) {
  const theme = useChartTheme();
  const touch = useMediaQuery('(hover: none)');
  const belowZero = data.some(p => Number(p[y.key]) < 0);
  return (
    <ChartFrame size={size} ariaLabel={ariaLabel}>
      <RechartsLineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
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
          domain={domain ?? ['auto', 'auto']}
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
        {belowZero && <ReferenceLine y={0} stroke={theme.axis} />}
        {reference && (
          <ReferenceLine
            y={reference.y}
            stroke={theme.axis}
            strokeDasharray="4 4"
            ifOverflow="extendDomain"
            label={{
              value: reference.label,
              position: 'insideTopRight',
              fill: theme.axis,
              fontSize: 11,
            }}
          />
        )}
        <Line
          dataKey={y.key}
          name={y.label}
          type="monotone"
          stroke={theme.accent}
          strokeWidth={2}
          // a lone point (or two) has no line to see: draw dots
          dot={data.length <= 3 ? { r: 3 } : false}
          activeDot={{ r: 4, stroke: theme.surface, strokeWidth: 2 }}
          isAnimationActive={false}
        />
      </RechartsLineChart>
    </ChartFrame>
  );
}

export default LineChart;
