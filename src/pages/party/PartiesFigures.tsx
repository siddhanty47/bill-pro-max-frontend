/** The parties list's key figures: owed to the business, advances held and how many owe. */
import { useGetOutstandingSummaryQuery } from '../../api/partyApi';
import { FitAmount, SummaryStrip } from '../../components/ui';

export function PartiesFigures({ businessId }: { businessId: string }) {
  const { data, isLoading } = useGetOutstandingSummaryQuery(businessId, { skip: !businessId });
  if (isLoading) return <SummaryStrip loading aria-label="Parties summary" items={[]} />;
  if (!data) return null;
  const owing = data.parties.filter(p => p.outstanding > 0);
  const owed = owing.reduce((n, p) => n + p.outstanding, 0);
  const advance = data.parties.reduce((n, p) => n + Math.max(0, -p.outstanding), 0);
  return (
    <SummaryStrip
      aria-label="Parties summary"
      items={[
        {
          label: 'To collect',
          value: <FitAmount value={owed} />,
          mono: true,
          tone: owed > 0 ? 'negative' : undefined,
        },
        { label: 'Parties that owe', value: `${owing.length}`, mono: true },
        { label: 'Advances and dues to parties', value: <FitAmount value={advance} />, mono: true },
      ]}
    />
  );
}
