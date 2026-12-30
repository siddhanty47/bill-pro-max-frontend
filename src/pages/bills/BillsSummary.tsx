/**
 * Key money facts above the bills table: outstanding, overdue bills, billed last month (bills are
 * dated at month end) with the running bill from the 1st to today, and collected this month.
 * Read from the dashboard endpoints (cached and shared with the dashboard); a fact the role
 * cannot read is absent and simply not shown.
 */
import {
  useGetDashboardSummaryQuery,
  MONTH_TO_DATE_MAX_AGE,
  useGetMonthToDateQuery,
  useGetNavCountsQuery,
} from '../../api/dashboardApi';
import { CoinLoader, FitAmount, SummaryStrip, type SummaryItem } from '../../components/ui';
import { ChangeText } from '../dashboard/ChangeText';
import { dayRange, istMonthLabel, monthChange } from '../dashboard/dashboardFormat';

export function BillsSummary({ businessId }: { businessId: string }) {
  const { data: summary, isLoading } = useGetDashboardSummaryQuery(businessId, {
    skip: !businessId,
  });
  const { data: counts } = useGetNavCountsQuery(businessId, { skip: !businessId });
  // The running bill prices every site: asked for only when bills are readable
  const lastMonth = summary?.billedLastMonth;
  const { data: running, isError: runningFailed } = useGetMonthToDateQuery(businessId, {
    skip: !businessId || !lastMonth,
    refetchOnMountOrArgChange: MONTH_TO_DATE_MAX_AGE,
  });

  if (isLoading) return <SummaryStrip loading items={[]} aria-label="Bills summary" />;
  const items: SummaryItem[] = [];
  if (summary?.aging) {
    const due = summary.aging.total;
    items.push({
      label: 'Outstanding',
      value: <FitAmount value={due} />,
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
  if (lastMonth) {
    const { change } = monthChange(lastMonth, istMonthLabel(-2));
    items.push({
      label: 'Billed last month',
      value: <FitAmount value={lastMonth.value} />,
      mono: true,
      hint: change && <ChangeText change={change} />,
    });
    items.push({
      label: 'Running bill this month',
      value: running ? (
        <FitAmount value={running.amount} />
      ) : runningFailed ? (
        '—'
      ) : (
        <CoinLoader size="sm" />
      ),
      mono: true,
      hint: running
        ? running.failedSites > 0
          ? 'Some sites not counted'
          : dayRange(running.from, running.to)
        : runningFailed
          ? 'Could not work out'
          : undefined,
    });
  } else if (summary?.billedThisMonth) {
    // An older backend: no last month or running bill
    items.push({
      label: 'Billed this month',
      value: <FitAmount value={summary.billedThisMonth.value} />,
      mono: true,
    });
  }
  if (summary?.collectedThisMonth) {
    items.push({
      label: 'Collected this month',
      value: <FitAmount value={summary.collectedThisMonth.value} />,
      mono: true,
    });
  }
  if (items.length === 0) return null;
  return <SummaryStrip items={items} aria-label="Bills summary" />;
}
