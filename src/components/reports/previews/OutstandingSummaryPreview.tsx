import type { OutstandingSummaryData } from '../../../types';
import { FULL_DATE, formatDate, formatMoney } from '../../../utils/format';
import { signedMoney } from '../../../utils/billMoney';
import { NotAdded, StatCard, Table, TBody, Td, Th, THead, TextLink, Tr } from '../../ui';
import { StatementShell, StatementSummary } from '../../statements/StatementShell';

/** Every party's money over a period */
export function OutstandingSummaryPreview({ data }: { data: OutstandingSummaryData }) {
  const t = data.totals;
  const period = `${formatDate(data.period.from, FULL_DATE)} – ${formatDate(data.period.to, FULL_DATE)}`;
  return (
    <StatementShell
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
              <Th align="right">Outstanding</Th>
              <Th nowrap>Last payment</Th>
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
                <Td align="right" mono nowrap>
                  {formatMoney(p.closing)}
                </Td>
                <Td nowrap>
                  {p.lastPaymentDate ? formatDate(p.lastPaymentDate, FULL_DATE) : <NotAdded />}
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
              <Td align="right" mono nowrap>
                {formatMoney(t.closing)}
              </Td>
              <Td />
            </Tr>
          </TBody>
        </Table>
      }
    >
      <StatementSummary>
        <StatCard label="Billed" value={formatMoney(t.billed)} />
        <StatCard label="Received" value={formatMoney(t.received)} valueTone="positive" />
        <StatCard label="Outstanding" value={formatMoney(t.closing)} tone="highlight" />
      </StatementSummary>
    </StatementShell>
  );
}
