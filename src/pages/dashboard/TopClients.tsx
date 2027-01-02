import { ChartCard, ChartExample, MeterList, TextLink } from '../../components/ui';
import type { TopClient } from '../../types';
import { ShortAmount } from './ShortAmount';
import styles from './Dashboard.module.css';

/** Share of billing from the top clients at which the headline turns amber */
const CONCENTRATED_PCT = 50;

/**
 * Who brought in the billing of the last 12 months: the share of the top 3, then the top 5 (each
 * linked to its party) and everyone else as "Others".
 */
export function TopClients({
  topClients,
  otherClients,
}: {
  topClients: TopClient[];
  otherClients: { count: number; billed12m: number };
}) {
  const total = topClients.reduce((n, c) => n + c.billed12m, 0) + otherClients.billed12m;
  const top = topClients.slice(0, 3);
  const pct = total > 0 ? Math.round((top.reduce((n, c) => n + c.billed12m, 0) / total) * 100) : 0;
  const bar = (value: number, label: string) => [
    { value, tone: 'accent' as const, label },
    { value: Math.max(0, total - value), tone: 'muted' as const, label: 'Everyone else' },
  ];
  const rows = [
    ...topClients.map(c => ({
      key: c.partyId,
      label: <TextLink to={`/parties/${c.partyId}`}>{c.name}</TextLink>,
      detail: (
        <span className="mono">
          <ShortAmount value={c.billed12m} />
        </span>
      ),
      segments: bar(c.billed12m, c.name),
    })),
    ...(otherClients.count > 0
      ? [
          {
            key: 'others',
            label: `Others (${otherClients.count})`,
            detail: (
              <span className="mono">
                <ShortAmount value={otherClients.billed12m} />
              </span>
            ),
            segments: bar(otherClients.billed12m, 'Others'),
          },
        ]
      : []),
  ];
  return (
    <ChartCard
      title="Top clients"
      fitContent
      headline={
        total > 0 ? (
          <>
            {top.length === 1 ? 'Top client is ' : `Top ${top.length} clients are `}
            <span className={pct >= CONCENTRATED_PCT ? styles.warning : undefined}>{pct}%</span> of
            your billing
          </>
        ) : undefined
      }
      actions={<TextLink to="/parties">All parties →</TextLink>}
    >
      <div className={styles.sectionBody}>
        {total > 0 && (
          <p className={styles.sectionNote}>
            If one of them pays late, a large share of your income is late.
          </p>
        )}
        <MeterList
          aria-label="Top clients"
          empty={
            <ChartExample
              shape="rows"
              what="The parties that bring in the most."
              when="Counted from bills of the last 12 months."
            />
          }
          rows={rows}
        />
      </div>
    </ChartCard>
  );
}
