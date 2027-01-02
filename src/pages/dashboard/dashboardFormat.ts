/** Small dashboard maths shared by the tiles and charts. */
import type { TrendDirection } from '../../components/ui';
import type { LastMonth, StockReturn, Trend } from '../../types';

/** A change shown with a ▲/▼ arrow (`direction`) before `text`; no direction = no arrow. */
export type Change = { direction?: TrendDirection; text: string };

/**
 * Month-on-month change: "▲ 12% vs last month" (positive) / "▼ 4% vs last month" (negative);
 * nothing when last month was 0.
 */
export function monthChange(
  { value, previous }: Trend,
  against = 'last month'
): {
  change?: Change;
  tone?: 'positive' | 'negative';
} {
  if (!previous) return {};
  // divided by the size of last month, so a smaller loss reads as a rise
  const pct = Math.round(((value - previous) / Math.abs(previous)) * 100);
  if (pct > 0) {
    return { change: { direction: 'up', text: `${pct}% vs ${against}` }, tone: 'positive' };
  }
  if (pct < 0) {
    return {
      change: { direction: 'down', text: `${Math.abs(pct)}% vs ${against}` },
      tone: 'negative',
    };
  }
  return { change: { text: `0% vs ${against}` } };
}

const SHORT_MONTH = new Intl.DateTimeFormat('en-IN', { month: 'short', timeZone: 'UTC' });

/** Short name of the month `offset` months from this one in India: -1 → last month ("Nov") */
export function istMonthLabel(offset: number, now: Date = new Date()): string {
  const wall = new Date(now.getTime() + 330 * 60 * 1000);
  return SHORT_MONTH.format(
    new Date(Date.UTC(wall.getUTCFullYear(), wall.getUTCMonth() + offset, 1))
  );
}

/** Days of one month, `YYYY-MM-DD` each: "1–21 Dec", or "1 Dec" for a single day */
export function dayRange(from: string, to: string): string {
  const day = (iso: string) => Number(iso.slice(8, 10));
  const month = SHORT_MONTH.format(new Date(`${to.slice(0, 7)}-01T00:00:00Z`));
  return from === to ? `${day(to)} ${month}` : `${day(from)}–${day(to)} ${month}`;
}

/** A percentage held to 0–100 (legacy data can put more on rent than in stock). */
export const clampPct = (n: number): number => Math.min(100, Math.max(0, Number(n) || 0));

/** Accessible name of a chart: its title, then the headline when there is one. */
export const chartLabel = (title: string, headline?: string): string =>
  headline ? `${title}: ${headline}` : title;

export const fmtCount = (n: number): string => n.toLocaleString('en-IN');

/**
 * Return on stock: rent a year as a % of what the stock cost, and how long stock takes to pay
 * for itself ("pays for itself in about 2 yr 8 mo"); no payback when nothing was earned.
 */
export function stockReturnText({ rent12m, stockValue }: StockReturn): {
  pct: number;
  payback?: string;
} {
  const rate = stockValue > 0 ? rent12m / stockValue : 0;
  const pct = Math.round(rate * 100);
  if (rate <= 0) return { pct };
  const months = Math.round(12 / rate);
  const years = Math.floor(months / 12);
  const rest = months % 12;
  const parts = [years ? `${years} yr` : '', rest ? `${rest} mo` : ''].filter(Boolean);
  return { pct, payback: `pays for itself in about ${parts.join(' ')}` };
}

/** "FY 26-27" from the financial year's 1 April (`YYYY-04-01`) */
export function fyLabel(from: string): string {
  const start = Number(from.slice(0, 4));
  return `FY ${String(start).slice(-2)}-${String(start + 1).slice(-2)}`;
}

/** Profit as a whole % of billed; null when nothing was billed */
export const marginPct = (profit: number, billed: number): number | null =>
  billed > 0 ? Math.round((profit / billed) * 100) : null;

/** A month (or year) of profit figures: `t` is its first day, `YYYY-MM-DD` */
export type ProfitPoint = { t: string; billed: number; costs: number; profit: number };

/**
 * Monthly profit added up per financial year (April to March), `t` = its 1 April. Years with
 * nothing billed are left out: before a business's bills are in the app they would read as pure
 * loss. `soFar` marks a year whose March is not in the months yet.
 */
export function byFinancialYear(months: ProfitPoint[]): Array<ProfitPoint & { soFar: boolean }> {
  const years = new Map<string, ProfitPoint & { soFar: boolean }>();
  for (const p of months) {
    const year = Number(p.t.slice(0, 4));
    const month = Number(p.t.slice(5, 7));
    const t = `${month >= 4 ? year : year - 1}-04-01`;
    const y = years.get(t) ?? { t, billed: 0, costs: 0, profit: 0, soFar: true };
    y.billed += p.billed;
    y.costs += p.costs;
    y.profit += p.profit;
    if (month === 3) y.soFar = false;
    years.set(t, y);
  }
  return [...years.values()].filter(y => y.billed > 0).sort((a, b) => a.t.localeCompare(b.t));
}

/** Under headline numbers that are all zero: why a new business sees nothing. Null otherwise. */
export function firstMonthNote({ billed, collected, profit, cashKept }: LastMonth): string | null {
  if (billed.value || collected.value || profit.value || cashKept.value) return null;
  return `These are for full months. ${istMonthLabel(0)} shows here in ${istMonthLabel(1)}.`;
}
