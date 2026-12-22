import type { CollectionsData } from '../../../types';
import { formatDate, formatMoney } from '../../../utils/format';
import { METHOD_LABELS } from '../../../pages/payments/paymentsCsv';
import { NotAdded, StatCard, Table, TBody, Td, Th, THead, TextLink, Tr } from '../../ui';
import { StatementShell, StatementSummary } from '../../statements/StatementShell';
import { registerPeriod } from './registerPeriod';

/** Payments received, with totals by mode */
export function CollectionsPreview({ data }: { data: CollectionsData }) {
  return (
    <StatementShell
      summary={
        <StatementSummary>
          {data.byMethod.map(m => (
            <StatCard
              key={m.method}
              label={`${METHOD_LABELS[m.method as keyof typeof METHOD_LABELS] ?? m.method} (${m.count})`}
              value={formatMoney(m.amount)}
            />
          ))}
          <StatCard label="Total received" value={formatMoney(data.total)} tone="highlight" />
        </StatementSummary>
      }
      title="Collections register"
      period={registerPeriod(data)}
      emptyMessage={data.rows.length === 0 ? 'No payments received in this period.' : undefined}
      body={
        <Table dense aria-label="Collections register">
          <THead>
            <Tr>
              <Th nowrap>Date</Th>
              <Th>Party</Th>
              <Th>Mode</Th>
              <Th hideOnMobile>Reference</Th>
              <Th hideOnMobile>Bill</Th>
              <Th align="right">Amount</Th>
            </Tr>
          </THead>
          <TBody>
            {data.rows.map(r => (
              <Tr key={r.paymentId}>
                <Td nowrap>
                  <TextLink to={`/transactions/${r.paymentId}`}>{formatDate(r.date)}</TextLink>
                </Td>
                <Td>
                  <TextLink to={`/parties/${r.partyId}`}>{r.party}</TextLink>
                  {r.siteCode && ` · ${r.siteCode}`}
                </Td>
                <Td>{METHOD_LABELS[r.method as keyof typeof METHOD_LABELS] ?? r.method}</Td>
                <Td hideOnMobile mono>
                  {r.reference || <NotAdded />}
                </Td>
                <Td hideOnMobile mono>
                  {r.billNumber || <NotAdded>On account</NotAdded>}
                </Td>
                <Td align="right" mono nowrap>
                  {formatMoney(r.amount)}
                </Td>
              </Tr>
            ))}
            <Tr variant="total">
              <Td>Total</Td>
              <Td />
              <Td />
              <Td hideOnMobile />
              <Td hideOnMobile />
              <Td align="right" mono nowrap>
                {formatMoney(data.total)}
              </Td>
            </Tr>
          </TBody>
        </Table>
      }
    />
  );
}
