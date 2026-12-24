/** The phone Home's headline number: which metric it shows and where its trend comes from. */
import type { DashboardMetric, DashboardSummary, LastMonth, SeriesPoint } from '../../../types';

export type HeroMetric = 'profit' | 'billed' | 'collected' | 'cash';
export type InsightTab = 'profit' | 'cash' | 'collect' | 'stock' | 'clients';

export type HeroMetricSpec = {
  value: HeroMetric;
  label: string;
  /** The series its sparkline reads, and the point key */
  series: DashboardMetric;
  key: string;
  /** The Insights tab with its full chart */
  tab: InsightTab;
};

export const HERO_METRICS: HeroMetricSpec[] = [
  { value: 'profit', label: 'Profit', series: 'profit', key: 'profit', tab: 'profit' },
  { value: 'billed', label: 'Billed', series: 'billing', key: 'billed', tab: 'collect' },
  { value: 'collected', label: 'Collected', series: 'billing', key: 'collected', tab: 'collect' },
  { value: 'cash', label: 'Cash kept', series: 'cash', key: 'kept', tab: 'cash' },
];

export const heroSpec = (m: HeroMetric): HeroMetricSpec =>
  HERO_METRICS.find(s => s.value === m) ?? HERO_METRICS[0];

/** Last full month's figure for the metric */
export function heroTrend(lastMonth: LastMonth, m: HeroMetric) {
  return {
    profit: lastMonth.profit,
    billed: lastMonth.billed,
    collected: lastMonth.collected,
    cash: lastMonth.cashKept,
  }[m];
}

const METRIC_KEY = 'bpm.home.metric';
const TAB_KEY = 'bpm.home.tab';

function read<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const v = localStorage.getItem(key) as T | null;
    return v && allowed.includes(v) ? v : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage blocked: the choice lasts until reload */
  }
}

export const readHeroMetric = (): HeroMetric =>
  read(
    METRIC_KEY,
    HERO_METRICS.map(s => s.value),
    'profit'
  );
export const saveHeroMetric = (m: HeroMetric) => write(METRIC_KEY, m);

export const INSIGHT_TABS: Array<{ id: InsightTab; label: string }> = [
  { id: 'profit', label: 'Profit' },
  { id: 'cash', label: 'Cash' },
  { id: 'collect', label: 'To collect' },
  { id: 'stock', label: 'Stock' },
  { id: 'clients', label: 'Clients' },
];

/** The Insights tabs the summary has data for (a role sees only what it can read) */
export function insightTabs(s: DashboardSummary): Array<{ id: InsightTab; label: string }> {
  const has: Record<InsightTab, boolean> = {
    profit: !!s.lastMonth,
    cash: s.collectedThisMonth !== undefined,
    collect: !!s.aging,
    stock: s.onRentPct !== undefined,
    clients: !!(s.topClients && s.otherClients) || !!(s.incomeSplit || s.spendingLastMonth),
  };
  return INSIGHT_TABS.filter(t => has[t.id]);
}

export const readInsightTab = (available: InsightTab[]): InsightTab =>
  read(TAB_KEY, available, available[0]);
export const saveInsightTab = (t: InsightTab) => write(TAB_KEY, t);

/** First day (`YYYY-MM-01`) of the month in India `offset` months from now */
export function istMonthStart(offset: number, now: Date = new Date()): string {
  const wall = new Date(now.getTime() + 330 * 60 * 1000);
  const d = new Date(Date.UTC(wall.getUTCFullYear(), wall.getUTCMonth() + offset, 1));
  return d.toISOString().slice(0, 10);
}

const LONG_MONTH = new Intl.DateTimeFormat('en-IN', { month: 'long', timeZone: 'UTC' });

/** Full name of the month in India `offset` months from now: -1 → "November" */
export const istMonthLong = (offset: number, now: Date = new Date()): string =>
  LONG_MONTH.format(new Date(`${istMonthStart(offset, now)}T00:00:00Z`));

/**
 * The sparkline's values: the full months up to last month (the running month would read as a
 * drop), the last `count` of them.
 */
export function sparkValues(
  points: SeriesPoint[],
  key: string,
  now: Date = new Date(),
  count = 12
): number[] {
  const thisMonth = istMonthStart(0, now);
  return points
    .filter(p => p.t < thisMonth)
    .map(p => Number(p[key]) || 0)
    .slice(-count);
}
