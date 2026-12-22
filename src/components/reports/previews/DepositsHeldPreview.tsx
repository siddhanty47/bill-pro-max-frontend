import type { DepositsHeldData } from '../../../types';
import { FULL_DATE, formatDate, formatMoney } from '../../../utils/format';
import { StatCard, Table, TBody, Td, Th, THead, TextLink, Tr } from '../../ui';
import { StatementShell, StatementSummary } from '../../statements/StatementShell';

/** Deposits held: each party site's security deposit and advance position today */
export function DepositsHeldPreview({ data }: { data: DepositsHeldData }) {
  const t = data.totals;
  return (
    <StatementShell
      summary={
        <StatementSummary>
          <StatCard label="Received" value={formatMoney(t.received)} />
          <StatCard label="Refunded" value={formatMoney(t.refunded)} />
          <StatCard label="Adjusted" value={formatMoney(t.adjusted)} />
          <StatCard label="Held" value={formatMoney(t.held)} tone="highlight" />
        </StatementSummary>
      }
      title="Deposits held"
      period={`As of ${formatDate(data.asOf, FULL_DATE)}`}
      emptyMessage={data.rows.length === 0 ? 'No deposits held.' : undefined}
      body={
        <Table dense aria-label="Deposits held">
          <THead>
            <Tr>
              <Th>Party</Th>
              <Th>Site</Th>
              <Th nowrap>Held as</Th>
              <Th align="right" hideOnMobile>
                Agreed
              </Th>
              <Th align="right" hideOnMobile>
                Received
              </Th>
              <Th align="right" hideOnMobile>
                Refunded
              </Th>
              <Th align="right" hideOnMobile>
                Adjusted
              </Th>
              <Th align="right">Held</Th>
            </Tr>
          </THead>
          <TBody>
            {data.rows.map(r => (
              <Tr key={`${r.partyId}:${r.siteCode ?? ''}:${r.purpose ?? 'security'}`}>
                <Td>
                  <TextLink to={`/parties/${r.partyId}`}>{r.partyName}</TextLink>
                </Td>
                <Td mono nowrap>
                  {r.siteCode ?? 'Default'}
                </Td>
                <Td nowrap>{r.purpose === 'advance' ? 'Advance' : 'Security deposit'}</Td>
                <Td align="right" mono nowrap hideOnMobile>
                  {formatMoney(r.agreed)}
                </Td>
                <Td align="right" mono nowrap hideOnMobile>
                  {formatMoney(r.received)}
                </Td>
                <Td align="right" mono nowrap hideOnMobile>
                  {formatMoney(r.refunded)}
                </Td>
                <Td align="right" mono nowrap hideOnMobile>
                  {formatMoney(r.adjusted)}
                </Td>
                <Td align="right" mono nowrap>
                  {formatMoney(r.held)}
                </Td>
              </Tr>
            ))}
            <Tr variant="total">
              <Td>Total</Td>
              <Td />
              <Td />
              <Td align="right" mono nowrap hideOnMobile>
                {formatMoney(t.agreed)}
              </Td>
              <Td align="right" mono nowrap hideOnMobile>
                {formatMoney(t.received)}
              </Td>
              <Td align="right" mono nowrap hideOnMobile>
                {formatMoney(t.refunded)}
              </Td>
              <Td align="right" mono nowrap hideOnMobile>
                {formatMoney(t.adjusted)}
              </Td>
              <Td align="right" mono nowrap>
                {formatMoney(t.held)}
              </Td>
            </Tr>
          </TBody>
        </Table>
      }
    />
  );
}
