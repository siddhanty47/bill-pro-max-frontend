/**
 * Above the challans table: drafts waiting to be confirmed (from the nav counts, shared with
 * the sidebar). Hidden when the role cannot read it.
 */
import { useGetNavCountsQuery } from '../../api/dashboardApi';
import { SummaryStrip } from '../../components/ui';

export function ChallansSummary({ businessId }: { businessId: string }) {
  const { data: counts } = useGetNavCountsQuery(businessId, { skip: !businessId });
  const drafts = counts?.draftChallans;
  if (drafts === undefined) return null;
  return (
    <SummaryStrip
      aria-label="Challans summary"
      items={[
        {
          label: 'Drafts to confirm',
          value: `${drafts}`,
          mono: true,
          tone: drafts > 0 ? 'warning' : undefined,
          hint: drafts > 0 ? 'They move no stock until confirmed' : undefined,
        },
      ]}
    />
  );
}
