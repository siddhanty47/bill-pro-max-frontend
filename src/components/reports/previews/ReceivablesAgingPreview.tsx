import type { ReceivablesAgingData } from '../../../types';
import { FULL_DATE, formatDate, formatMoney } from '../../../utils/format';
import { StatCard, Table, TBody, Td, Th, THead, TextLink, Tr } from '../../ui';
import { StatementShell, StatementSummary } from '../../statements/StatementShell';

/** What every party owes on a day, by age */
export function ReceivablesAgingPreview({ data }: { data: ReceivablesAgingData }) {
  const t = data.totals;
  return (
    <StatementShell
      summary={
        <StatementSummary>
          <StatCard label="0–30 days" value={formatMoney(t.current)} />
          <StatCard label="31–60 days" value={formatMoney(t.days31_60)} />
          <StatCard label="61–90 days" value={formatMoney(t.days61_90)} />
          <StatCard label="90+ days" value={formatMoney(t.days90Plus)} valueTone="negative" />
        </StatementSummary>
      }
      title="Receivables aging"
      period={`As of ${formatDate(data.asOf, FULL_DATE)}`}
      emptyMessage={data.parties.length === 0 ? 'Nothing due.' : undefined}
      body={
        <Table dense aria-label="Receivables aging">
          <THead>
            <Tr>
              <Th>Party</Th>
              <Th align="right">0–30 days</Th>
              <Th align="right">31–60 days</Th>
              <Th align="right">61–90 days</Th>
              <Th align="right">90+ days</Th>
              <Th align="right">Total due</Th>
            </Tr>
          </THead>
          <TBody>
            {data.parties.map(p => (
              <Tr key={p.partyId}>
                <Td>
                  <TextLink to={`/parties/${p.partyId}`}>{p.name}</TextLink>
                </Td>
                <Td align="right" mono nowrap>
                  {formatMoney(p.current)}
                </Td>
                <Td align="right" mono nowrap>
                  {formatMoney(p.days31_60)}
                </Td>
                <Td align="right" mono nowrap>
                  {formatMoney(p.days61_90)}
                </Td>
                <Td align="right" mono nowrap tone={p.days90Plus > 0 ? 'negative' : undefined}>
                  {formatMoney(p.days90Plus)}
                </Td>
                <Td align="right" mono nowrap>
                  {formatMoney(p.total)}
                </Td>
              </Tr>
            ))}
            <Tr variant="total">
              <Td>Total</Td>
              <Td align="right" mono nowrap>
                {formatMoney(t.current)}
              </Td>
              <Td align="right" mono nowrap>
                {formatMoney(t.days31_60)}
              </Td>
              <Td align="right" mono nowrap>
                {formatMoney(t.days61_90)}
              </Td>
              <Td align="right" mono nowrap>
                {formatMoney(t.days90Plus)}
              </Td>
              <Td align="right" mono nowrap>
                {formatMoney(t.total)}
              </Td>
            </Tr>
          </TBody>
        </Table>
      }
    />
  );
}
