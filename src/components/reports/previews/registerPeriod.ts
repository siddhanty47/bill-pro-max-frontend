import { FULL_DATE, formatDate } from '../../../utils/format';

/** "1 Apr 2026 – 30 Nov 2026 · Mehta (MEHT) · Site A" */
export function registerPeriod(data: {
  period: { from: string; to: string };
  filters: string;
}): string {
  const range = `${formatDate(data.period.from, FULL_DATE)} – ${formatDate(data.period.to, FULL_DATE)}`;
  return data.filters ? `${range} · ${data.filters}` : range;
}
