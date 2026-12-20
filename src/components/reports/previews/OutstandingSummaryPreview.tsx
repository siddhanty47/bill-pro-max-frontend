import type { OutstandingSummaryData } from '../../../types';
import { FULL_DATE, formatDate, formatMoney } from '../../../utils/format';
import { signedMoney } from '../../../utils/billMoney';
import { StatCard, Table, TBody, Td, Th, THead, TextLink, Tr } from '../../ui';
import { StatementShell, StatementSummary } from '../../statements/StatementShell';

/** Every party's money over a period */
export function OutstandingSummaryPreview({ data }: { data: OutstandingSummaryData }) {
  const t = data.totals;
  // Payouts and purchases are rare: each column shows only when the period has one
  const showPaidOut = data.parties.some(p => p.paidOut);
  const showPurchases = data.parties.some(p => p.purchases);
  const period = `${formatDate(data.period.from, FULL_DATE)} – ${formatDate(data.period.to, FULL_DATE)}`;
  return (
    <StatementShell
      summary={
        <StatementSummary>
          <StatCard label="Billed" value={formatMoney(t.billed)} />
          <StatCard label="Received" value={formatMoney(t.received)} valueTone="positive" />
          {showPaidOut && (
            <StatCard label="Paid out" value={formatMoney(t.paidOut)} valueTone="negative" />
          )}
          <StatCard label="Outstanding" value={formatMoney(t.closing)} tone="highlight" />
        </StatementSummary>
      }
      title="Outstanding summary"
      period={period}
      emptyMessage={data.parties.length === 0 ? 'No money moved in this period.' : undefined}
      body={
        <Table dense aria-label="Outstanding summary">
          <THead>
            <Tr>
              <Th>Party</Th>
              <Th align="right">Opening</Th>
              <Th align="right">Billed</Th>
              <Th align="right">Notes</Th>
              <Th align="right">Received</Th>
              {showPaidOut && <Th align="right">Paid out</Th>}
              {showPurchases && <Th align="right">Purchases</Th>}
              <Th align="right">Outstanding</Th>
            </Tr>
          </THead>
          <TBody>
            {data.parties.map(p => (
              <Tr key={p.partyId}>
                <Td>
                  <TextLink to={`/parties/${p.partyId}`}>{p.name}</TextLink>
                </Td>
                <Td align="right" mono nowrap>
                  {formatMoney(p.opening)}
                </Td>
                <Td align="right" mono nowrap>
                  {formatMoney(p.billed)}
                </Td>
                <Td align="right" mono nowrap>
                  {signedMoney(p.notes)}
                </Td>
                <Td align="right" mono nowrap>
                  {formatMoney(p.received)}
                </Td>
                {showPaidOut && (
                  <Td align="right" mono nowrap>
                    {formatMoney(p.paidOut)}
                  </Td>
                )}
                {showPurchases && (
                  <Td align="right" mono nowrap>
                    {formatMoney(p.purchases ?? 0)}
                  </Td>
                )}
                <Td align="right" mono nowrap>
                  {formatMoney(p.closing)}
                </Td>
              </Tr>
            ))}
            <Tr variant="total">
              <Td>Total</Td>
              <Td align="right" mono nowrap>
                {formatMoney(t.opening)}
              </Td>
              <Td align="right" mono nowrap>
                {formatMoney(t.billed)}
              </Td>
              <Td align="right" mono nowrap>
                {signedMoney(t.notes)}
              </Td>
              <Td align="right" mono nowrap>
                {formatMoney(t.received)}
              </Td>
              {showPaidOut && (
                <Td align="right" mono nowrap>
                  {formatMoney(t.paidOut)}
                </Td>
              )}
              {showPurchases && (
                <Td align="right" mono nowrap>
                  {formatMoney(t.purchases ?? 0)}
                </Td>
              )}
              <Td align="right" mono nowrap>
                {formatMoney(t.closing)}
              </Td>
            </Tr>
          </TBody>
        </Table>
      }
    />
  );
}
