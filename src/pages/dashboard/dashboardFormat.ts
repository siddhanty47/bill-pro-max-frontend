/** Small dashboard maths shared by the tiles and charts. */
import type { TrendDirection } from '../../components/ui';
import type { Trend } from '../../types';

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
