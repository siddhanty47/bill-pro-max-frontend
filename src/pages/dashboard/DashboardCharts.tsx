import { lazy, Suspense, type ReactNode } from 'react';
import { ChartCard, type ChartCardProps } from '../../components/ui';
import { useGetDashboardSeriesQuery } from '../../api/dashboardApi';
import { useRangePreset } from '../../hooks/useRangePreset';
import { formatMoney, formatMoneyCompact } from '../../utils/format';
import type { DashboardMetric, RangeKey, SeriesPoint } from '../../types';
import { changeText, chartLabel, clampPct, steelChange } from './dashboardFormat';
import { ChangeText } from './ChangeText';
import type { ScrollBarChart as ScrollBarChartComponent } from '../../components/charts/ScrollBarChart';

// recharts stays out of the main bundle: the chart bodies load on first render.
const BarLineChart = lazy(() => import('../../components/charts/BarLineChart'));
const LineChart = lazy(() => import('../../components/charts/LineChart'));
/** Typed as the generic component (a type-only import: no Recharts in this chunk). */
export const ScrollBarChart = lazy(
  () => import('../../components/charts/ScrollBarChart')
) as unknown as typeof ScrollBarChartComponent;

const BILLING_PRESETS: RangeKey[] = ['3M', '6M', '1Y', '3Y', 'ALL'];
const UTILIZATION_PRESETS: RangeKey[] = ['1M', '3M', '6M', '1Y', '3Y', 'ALL'];
const STEEL_PRESETS: RangeKey[] = ['1Y', '3Y', 'ALL'];

const NO_DATA = 'No data yet';
const NOT_AVAILABLE = 'Not available';

const num = (p: SeriesPoint, key: string): number => Number(p[key]) || 0;
const pctLabel = (n: number) => `${Math.round(n)}%`;
const indexLabel = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 1 });

/** One series for the chart's remembered range; `error` covers a 403/500 for that series only. */
function useSeries(
  businessId: string,
  metric: DashboardMetric,
  presets: RangeKey[],
  fallback: RangeKey
) {
  const [range, setRange] = useRangePreset(metric, presets, fallback);
  const { currentData, isError } = useGetDashboardSeriesQuery({ businessId, metric, range });
  return {
    range,
    setRange,
    series: currentData,
    loading: !currentData && !isError,
    error: isError,
  };
}

/** ChartCard whose body is a lazy chart: the card shows its spinner until the chunk arrives. */
export function LazyChartCard({
  children,
  ...card
}: Omit<ChartCardProps, 'children'> & { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <ChartCard {...card} headline={undefined} empty={undefined} loading>
          {null}
        </ChartCard>
      }
    >
      <ChartCard {...card}>{children}</ChartCard>
    </Suspense>
  );
}

export function BillingChart({ businessId }: { businessId: string }) {
  const { range, setRange, series, loading, error } = useSeries(
    businessId,
    'billing',
    BILLING_PRESETS,
    '1Y'
  );
  const points = series?.points ?? [];
  const billed = points.reduce((s, p) => s + num(p, 'billed'), 0);
  const collected = points.reduce((s, p) => s + num(p, 'collected'), 0);
  const hasData = billed > 0 || collected > 0;
  const share = billed > 0 ? ` (${Math.round((collected / billed) * 100)}%)` : '';
  const title = 'Billed vs collected';
  const headline = hasData
    ? `${formatMoneyCompact(billed)} billed · ${formatMoneyCompact(collected)} collected${share}`
    : undefined;
  return (
    <LazyChartCard
      title={title}
      headline={headline}
      presets={BILLING_PRESETS}
      range={range}
      onRangeChange={setRange}
      loading={loading}
      empty={error ? NOT_AVAILABLE : hasData ? undefined : NO_DATA}
    >
      {series && (
        <BarLineChart
          data={points}
          bucket={series.bucket}
          bars={[{ key: 'billed', label: 'Billed' }]}
          line={{ key: 'collected', label: 'Collected' }}
          format={formatMoneyCompact}
          tooltipFormat={formatMoney}
          ariaLabel={chartLabel(title, headline)}
        />
      )}
    </LazyChartCard>
  );
}

export function UtilizationChart({ businessId }: { businessId: string }) {
  const { range, setRange, series, loading, error } = useSeries(
    businessId,
    'utilization',
    UTILIZATION_PRESETS,
    '6M'
  );
  const raw = series?.points ?? [];
  const points = raw.map(p => ({ ...p, pct: clampPct(num(p, 'pct')) }));
  const hasData = raw.some(p => num(p, 'total') > 0 || num(p, 'pct') > 0);
  // average only buckets with stock: buckets before the first stock would pull it down
  const stocked = points.filter(p => num(p, 'total') > 0);
  const avg = stocked.length
    ? Math.round(stocked.reduce((s, p) => s + p.pct, 0) / stocked.length)
    : 0;
  const title = 'Stock on rent %';
  const headline = hasData ? `avg ${avg}% on rent` : undefined;
  return (
    <LazyChartCard
      title={title}
      headline={headline}
      presets={UTILIZATION_PRESETS}
      range={range}
      onRangeChange={setRange}
      loading={loading}
      empty={error ? NOT_AVAILABLE : hasData ? undefined : NO_DATA}
    >
      {series && (
        <LineChart
          data={points}
          bucket={series.bucket}
          y={{ key: 'pct', label: 'On rent' }}
          domain={[0, 100]}
          format={pctLabel}
          ariaLabel={chartLabel(title, headline)}
        />
      )}
    </LazyChartCard>
  );
}

export function SteelChart({ businessId }: { businessId: string }) {
  const { range, setRange, series, loading, error } = useSeries(
    businessId,
    'steel',
    STEEL_PRESETS,
    '1Y'
  );
  const points = series?.points ?? [];
  const hasData = !error && points.length > 0;
  const title = 'Steel price index';
  const change = hasData ? steelChange(series?.changePct, range) : undefined;
  return (
    <LazyChartCard
      title={title}
      subtitle="Govt WPI · mild steel bars & rods · monthly"
      headline={change && <ChangeText change={change} />}
      presets={STEEL_PRESETS}
      range={range}
      onRangeChange={setRange}
      loading={loading}
      empty={hasData || loading ? undefined : 'Steel index not available'}
    >
      {series && (
        <LineChart
          data={points}
          bucket={series.bucket}
          y={{ key: 'index', label: 'Index' }}
          format={indexLabel}
          ariaLabel={chartLabel(title, change && changeText(change))}
        />
      )}
    </LazyChartCard>
  );
}
