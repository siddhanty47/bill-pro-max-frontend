/**
 * Key money facts above the bills table: outstanding, overdue bills, billed and collected this
 * month. Read from the dashboard endpoints (cached and shared with the dashboard); a fact the
 * role cannot read is absent and simply not shown.
 */
import { useGetDashboardSummaryQuery, useGetNavCountsQuery } from '../../api/dashboardApi';
import { SummaryStrip, type SummaryItem } from '../../components/ui';
import { formatMoney } from '../../utils/format';

export function BillsSummary({ businessId }: { businessId: string }) {
  const { data: summary } = useGetDashboardSummaryQuery(businessId, { skip: !businessId });
  const { data: counts } = useGetNavCountsQuery(businessId, { skip: !businessId });

  const items: SummaryItem[] = [];
  if (summary?.aging) {
    const due = summary.aging.total;
    items.push({
      label: 'Outstanding',
      value: formatMoney(due),
      mono: true,
      tone: due > 0 ? 'negative' : undefined,
    });
  }
  if (counts?.overdueBills !== undefined) {
    items.push({
      label: 'Overdue bills',
      value: `${counts.overdueBills}`,
      mono: true,
      tone: counts.overdueBills > 0 ? 'warning' : undefined,
    });
  }
  if (summary?.billedThisMonth) {
    items.push({
      label: 'Billed this month',
      value: formatMoney(summary.billedThisMonth.value),
      mono: true,
    });
  }
  if (summary?.collectedThisMonth) {
    items.push({
      label: 'Collected this month',
      value: formatMoney(summary.collectedThisMonth.value),
      mono: true,
    });
  }
  if (items.length === 0) return null;
  return <SummaryStrip items={items} aria-label="Bills summary" />;
}
