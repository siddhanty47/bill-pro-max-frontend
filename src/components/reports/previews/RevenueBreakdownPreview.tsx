import type { RevenueBreakdownData, RevenueRow } from '../../../types';
import { formatMoney } from '../../../utils/format';
import { signedMoney } from '../../../utils/billMoney';
import { StatCard, Table, TBody, Td, Th, THead, TextLink, Tr } from '../../ui';
import { StatementShell, StatementSummary } from '../../statements/StatementShell';
import { registerPeriod } from './registerPeriod';

const FIRST = { month: 'Month', party: 'Party', item: 'Item' } as const;

function RowLabel({ row, groupBy }: { row: RevenueRow; groupBy: RevenueBreakdownData['groupBy'] }) {
  if (row.key.startsWith('~') || groupBy === 'month') return <>{row.label}</>;
  const to = groupBy === 'party' ? `/parties/${row.key}` : `/inventory/${row.key}`;
  return <TextLink to={to}>{row.label}</TextLink>;
}

/** Pre-tax revenue by month, party or item */
export function RevenueBreakdownPreview({ data }: { data: RevenueBreakdownData }) {
  const t = data.totals;
  return (
    <StatementShell
      title="Revenue breakdown"
      period={`${registerPeriod(data)} · by ${FIRST[data.groupBy].toLowerCase()}`}
      emptyMessage={data.rows.length === 0 ? 'No revenue in this period.' : undefined}
      body={
        <Table dense aria-label="Revenue breakdown">
          <THead>
            <Tr>
              <Th>{FIRST[data.groupBy]}</Th>
              <Th align="right">Rent</Th>
              <Th align="right">Damage</Th>
              <Th align="right">Cartage</Th>
              <Th align="right" hideOnMobile>
                Discount
              </Th>
              <Th align="right" hideOnMobile>
                Notes
              </Th>
              <Th align="right">Net</Th>
            </Tr>
          </THead>
          <TBody>
            {[...data.rows, { ...t, key: '~total', label: 'Total' }].map(r => (
              <Tr key={r.key} variant={r.key === '~total' ? 'total' : undefined}>
                <Td>
                  <RowLabel row={r} groupBy={data.groupBy} />
                </Td>
                <Td align="right" mono nowrap>
                  {formatMoney(r.rent)}
                </Td>
                <Td align="right" mono nowrap>
                  {formatMoney(r.damage)}
                </Td>
                <Td align="right" mono nowrap>
                  {formatMoney(r.cartage)}
                </Td>
                <Td align="right" mono nowrap hideOnMobile>
                  {formatMoney(r.discount)}
                </Td>
                <Td align="right" mono nowrap hideOnMobile>
                  {signedMoney(r.notes)}
                </Td>
                <Td align="right" mono nowrap>
                  {formatMoney(r.net)}
                </Td>
              </Tr>
            ))}
          </TBody>
        </Table>
      }
    >
      <StatementSummary>
        <StatCard label="Rent" value={formatMoney(t.rent)} />
        <StatCard label="Damage + cartage" value={formatMoney(t.damage + t.cartage)} />
        <StatCard label="Net revenue" value={formatMoney(t.net)} tone="highlight" />
      </StatementSummary>
    </StatementShell>
  );
}
