import { lazy, Suspense, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  ChartCard,
  ChartExample,
  SegmentedControl,
  CoinChart,
  type ChartCardProps,
} from '../../components/ui';
import { useGetDashboardSeriesQuery } from '../../api/dashboardApi';
import { useRangePreset } from '../../hooks/useRangePreset';
import { formatMoney, formatMoneyCompact } from '../../utils/format';
import type { DashboardMetric, RangeKey, SeriesPoint } from '../../types';
import {
  byFinancialYear,
  chartLabel,
  clampPct,
  fyLabel,
  marginPct,
  type ProfitPoint,
} from './dashboardFormat';
import { ShortAmount } from './ShortAmount';
import styles from './Dashboard.module.css';

// recharts stays out of the main bundle: the chart bodies load on first render.
const BarLineChart = lazy(() => import('../../components/charts/BarLineChart'));
const LineChart = lazy(() => import('../../components/charts/LineChart'));
const BILLING_PRESETS: RangeKey[] = ['3M', '6M', '1Y', '3Y', 'ALL'];
const UTILIZATION_PRESETS: RangeKey[] = ['1M', '3M', '6M', '1Y', '3Y', 'ALL'];
const MONEY_PRESETS: RangeKey[] = ['6M', '1Y', '3Y', 'ALL'];

/** "in the last 12 months" / "over 3 years": the period a chart headline adds up */
const periodText = (range: RangeKey): string =>
  ({
    '1M': 'in the last month',
    '3M': 'in the last 3 months',
    '6M': 'in the last 6 months',
    '1Y': 'in the last 12 months',
    '3Y': 'over 3 years',
    ALL: 'over all time',
  })[range];

/** A headline amount, green above zero and red below */
function SignedAmount({ value }: { value: number }) {
  return (
    <span className={value < 0 ? styles.negative : value > 0 ? styles.positive : undefined}>
      <ShortAmount value={value} />
    </span>
  );
}

const NOT_AVAILABLE = 'Not available';

const num = (p: SeriesPoint, key: string): number => Number(p[key]) || 0;
const pctLabel = (n: number) => `${Math.round(n)}%`;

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

/** Profit by month or by financial year; one choice for both profit cards, remembered. */
type ProfitView = 'month' | 'year';
const PROFIT_VIEW_KEY = 'bpm.dash.profitView';
const PROFIT_VIEWS: Array<{ value: ProfitView; label: string }> = [
  { value: 'month', label: 'Monthly' },
  { value: 'year', label: 'Yearly' },
];

function readProfitView(): ProfitView {
  try {
    return localStorage.getItem(PROFIT_VIEW_KEY) === 'year' ? 'year' : 'month';
  } catch {
    return 'month';
  }
}

/** A % in the headline, green above zero and red below */
function SignedPct({ value }: { value: number }) {
  return (
    <span className={value < 0 ? styles.negative : value > 0 ? styles.positive : undefined}>
      {value}%
    </span>
  );
}

const PROFIT_FOOTNOTE =
  'Costs are salaries, payouts and stock wear. Every purchase is stock: it is counted as 1/120 of its cost each month for 10 years.';

/**
 * Profit, two cards side by side: the amount (billed and costs as bars, profit as a line) and
 * profit as a % of billing. Monthly follows the range presets; Yearly adds every month up per
 * financial year (April to March) from the whole history, years with no billing left out. The
 * figures come from the backend (`metric=profit`).
 */
export function ProfitSection({ businessId }: { businessId: string }) {
  const [view, setViewState] = useState<ProfitView>(readProfitView);
  const setView = (next: ProfitView) => {
    setViewState(next);
    try {
      localStorage.setItem(PROFIT_VIEW_KEY, next);
    } catch {
      /* storage unavailable: the choice just won't be remembered */
    }
  };
  const [range, setRange] = useRangePreset('profit', MONEY_PRESETS, '1Y');
  const yearly = view === 'year';
  const { currentData: series, isError: error } = useGetDashboardSeriesQuery({
    businessId,
    metric: 'profit',
    range: yearly ? 'ALL' : range,
  });
  const loading = !series && !error;
  const months: ProfitPoint[] = (series?.points ?? []).map(p => ({
    t: p.t,
    billed: num(p, 'billed'),
    costs: num(p, 'running') + num(p, 'wear'),
    profit: num(p, 'profit'),
  }));
  const years = yearly ? byFinancialYear(months) : [];
  const points: ProfitPoint[] = yearly ? years : months;
  const latest = years[years.length - 1];
  // Yearly headlines speak of the latest year; monthly ones add up the range
  const scope = yearly
    ? latest
      ? `in ${fyLabel(latest.t)}${latest.soFar ? ' so far' : ''}`
      : ''
    : periodText(range);
  const totals = yearly && latest ? [latest] : points;
  const billed = totals.reduce((s, p) => s + p.billed, 0);
  const profit = totals.reduce((s, p) => s + p.profit, 0);
  const margin = marginPct(profit, billed);
  const hasData = points.some(p => p.billed || p.costs);
  const emptyWith = (shape: 'bars' | 'line', what: string) =>
    error ? (
      NOT_AVAILABLE
    ) : hasData ? undefined : (
      <ChartExample
        shape={shape}
        what={what}
        when="Full months only: a month shows after it ends."
      />
    );
  const unvalued = series?.unvaluedItems ?? 0;
  const tickFormat = yearly ? fyLabel : undefined;
  const bucket = series?.bucket ?? 'month';
  const rangeProps = yearly ? {} : { presets: MONEY_PRESETS, range, onRangeChange: setRange };
  const viewSwitch = (
    <SegmentedControl
      label="Profit by"
      size="sm"
      options={PROFIT_VIEWS}
      value={view}
      onChange={setView}
    />
  );

  const share = margin !== null ? ` · ${margin}% of what you billed` : '';
  const amountText = `${formatMoneyCompact(profit)} profit ${scope}${share}`;
  const pctText = margin !== null ? `${margin}% of billing ${scope}` : undefined;
  const pctPoints = points.map(p => ({ t: p.t, pct: marginPct(p.profit, p.billed) }));

  return (
    <div className={styles.pair}>
      <LazyChartCard
        title="Profit"
        actions={viewSwitch}
        headline={
          hasData ? (
            <>
              <SignedAmount value={profit} /> profit {scope}
              {share}
            </>
          ) : undefined
        }
        {...rangeProps}
        loading={loading}
        empty={emptyWith('bars', 'What you billed, what it cost and what you kept, each month.')}
        footnote={
          <>
            {PROFIT_FOOTNOTE}
            {series?.salariesIncluded === false && ' Salaries not included.'}
            {unvalued > 0 && (
              <>
                {' '}
                <Link to="/inventory">
                  {unvalued === 1
                    ? '1 item has no cost, so its wear is not counted'
                    : `${unvalued} items have no cost, so their wear is not counted`}
                </Link>
              </>
            )}
          </>
        }
      >
        {series && (
          <BarLineChart
            data={points}
            bucket={bucket}
            tickFormat={tickFormat}
            bars={[
              { key: 'billed', label: 'Billed', tone: 'neutral' },
              { key: 'costs', label: 'Costs', tone: 'negative' },
            ]}
            line={{ key: 'profit', label: 'Profit', tone: 'positive' }}
            format={formatMoneyCompact}
            tooltipFormat={formatMoney}
            ariaLabel={chartLabel('Profit', hasData ? amountText : undefined)}
          />
        )}
      </LazyChartCard>
      <LazyChartCard
        title="Profit %"
        actions={viewSwitch}
        headline={
          hasData && margin !== null ? (
            <>
              <SignedPct value={margin} /> of billing {scope}
            </>
          ) : undefined
        }
        {...rangeProps}
        loading={loading}
        empty={emptyWith('line', 'How much of every ₹100 you billed was profit.')}
        footnote={
          yearly
            ? 'Profit ÷ billed for each financial year (April to March). Years with no billing in the app are left out.'
            : 'Profit ÷ billed for each month. A month with no billing is left blank.'
        }
      >
        {series && (
          <LineChart
            data={pctPoints as SeriesPoint[]}
            bucket={bucket}
            tickFormat={tickFormat}
            y={{ key: 'pct', label: 'Profit %' }}
            reference={
              !yearly && margin !== null ? { y: margin, label: `Average ${margin}%` } : undefined
            }
            format={pctLabel}
            ariaLabel={chartLabel('Profit %', hasData ? pctText : undefined)}
          />
        )}
      </LazyChartCard>
    </div>
  );
}

/**
 * Monthly cash: money in and money out as bars, what was kept as a line. Stock bought in the
 * range shows in the headline; security deposits held (owed back) as a note.
 */
export function CashChart({
  businessId,
  depositsHeld = 0,
}: {
  businessId: string;
  depositsHeld?: number;
}) {
  const { range, setRange, series, loading, error } = useSeries(
    businessId,
    'cash',
    MONEY_PRESETS,
    '1Y'
  );
  const points = series?.points ?? [];
  const kept = points.reduce((s, p) => s + num(p, 'kept'), 0);
  const stock = points.reduce((s, p) => s + num(p, 'stockBought'), 0);
  const hasData = points.some(p => num(p, 'in') || num(p, 'out'));
  const stockText = stock > 0 ? ` · ${formatMoneyCompact(stock)} went into new stock` : '';
  const title = 'Cash in and out';
  return (
    <LazyChartCard
      title={title}
      headline={
        hasData ? (
          <>
            <SignedAmount value={kept} /> cash kept {periodText(range)}
            {stockText}
          </>
        ) : undefined
      }
      presets={MONEY_PRESETS}
      range={range}
      onRangeChange={setRange}
      loading={loading}
      empty={
        error ? (
          NOT_AVAILABLE
        ) : hasData ? undefined : (
          <ChartExample
            shape="bars"
            what="Money received and paid, and what was left, each month."
            when="A bar shows for each month with money in or out."
          />
        )
      }
      footnote={
        <>
          Every rupee received and paid, stock purchases included. Months when you bought stock show
          lower here.
          {series?.salariesIncluded === false && ' Salaries not included.'}
          {depositsHeld > 0 &&
            ` ${formatMoneyCompact(depositsHeld)} held as security deposits is owed back to clients.`}
        </>
      }
    >
      {series && (
        <BarLineChart
          data={points}
          bucket={series.bucket}
          bars={[
            { key: 'in', label: 'Money in', tone: 'positive' },
            { key: 'out', label: 'Money out', tone: 'negative' },
          ]}
          line={{ key: 'kept', label: 'Kept', tone: 'info' }}
          format={formatMoneyCompact}
          tooltipFormat={formatMoney}
          ariaLabel={chartLabel(
            title,
            hasData
              ? `${formatMoneyCompact(kept)} cash kept ${periodText(range)}${stockText}`
              : undefined
          )}
        />
      )}
    </LazyChartCard>
  );
}

/** A chart inside a section card: its own small heading, range buttons and the lazy chart. */
function InnerChart({
  title,
  presets,
  range,
  onRangeChange,
  empty,
  children,
}: {
  title: string;
  presets: RangeKey[];
  range: RangeKey;
  onRangeChange: (r: RangeKey) => void;
  empty?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={styles.innerChart}>
      <div className={styles.innerHead}>
        <h3 className={styles.innerTitle}>{title}</h3>
        <SegmentedControl
          size="sm"
          label={`${title} range`}
          value={range}
          onChange={onRangeChange}
          options={presets.map(p => ({ value: p, label: p === 'ALL' ? 'All' : p }))}
        />
      </div>
      {empty ? (
        <div className={styles.innerEmpty}>{empty}</div>
      ) : (
        <div className={styles.innerBody}>
          <Suspense fallback={<CoinChart />}>{children}</Suspense>
        </div>
      )}
    </div>
  );
}

/** Billed vs collected by month, inside Money to collect */
export function BillingTrend({ businessId }: { businessId: string }) {
  const { range, setRange, series, loading, error } = useSeries(
    businessId,
    'billing',
    BILLING_PRESETS,
    '1Y'
  );
  const points = series?.points ?? [];
  const hasData = points.some(p => num(p, 'billed') > 0 || num(p, 'collected') > 0);
  const title = 'Billed vs collected';
  return (
    <InnerChart
      title={title}
      presets={BILLING_PRESETS}
      range={range}
      onRangeChange={setRange}
      empty={
        loading ? undefined : error ? (
          NOT_AVAILABLE
        ) : hasData ? undefined : (
          <ChartExample
            shape="bars"
            what="What you billed beside what customers paid."
            when="A bar shows for each month with a bill or a payment."
          />
        )
      }
    >
      {series && (
        <BarLineChart
          data={points}
          bucket={series.bucket}
          bars={[{ key: 'billed', label: 'Billed', tone: 'neutral' }]}
          line={{ key: 'collected', label: 'Collected', tone: 'info' }}
          format={formatMoneyCompact}
          tooltipFormat={formatMoney}
          ariaLabel={title}
        />
      )}
    </InnerChart>
  );
}

/** Share of stock on rent over time, inside Stock at work */
export function UtilizationTrend({ businessId }: { businessId: string }) {
  const { range, setRange, series, loading, error } = useSeries(
    businessId,
    'utilization',
    UTILIZATION_PRESETS,
    '6M'
  );
  const raw = series?.points ?? [];
  const points = raw.map(p => ({ ...p, pct: clampPct(num(p, 'pct')) }));
  const hasData = raw.some(p => num(p, 'total') > 0 || num(p, 'pct') > 0);
  const title = 'Stock on rent %';
  return (
    <InnerChart
      title={title}
      presets={UTILIZATION_PRESETS}
      range={range}
      onRangeChange={setRange}
      empty={
        loading ? undefined : error ? (
          NOT_AVAILABLE
        ) : hasData ? undefined : (
          <ChartExample
            shape="line"
            what="How much of your stock is at sites, day by day."
            when="The line starts when your items have counts."
          />
        )
      }
    >
      {series && (
        <LineChart
          data={points}
          bucket={series.bucket}
          y={{ key: 'pct', label: 'On rent' }}
          domain={[0, 100]}
          format={pctLabel}
          ariaLabel={title}
        />
      )}
    </InnerChart>
  );
}
