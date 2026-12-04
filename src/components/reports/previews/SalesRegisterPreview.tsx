import type { SalesRegisterData, SalesRow } from '../../../types';
import { formatDate, formatMoney } from '../../../utils/format';
import { DocNumber, NotAdded, StatCard, Table, TBody, Td, Th, THead, TextLink, Tr } from '../../ui';
import { StatementShell, StatementSummary } from '../../statements/StatementShell';
import { registerPeriod } from './registerPeriod';

const KIND: Record<SalesRow['kind'], string> = {
  bill: 'Invoice',
  credit: 'Credit note',
  debit: 'Debit note',
};

/** GST sales register: issued bills and notes */
export function SalesRegisterPreview({ data }: { data: SalesRegisterData }) {
  const t = data.totals;
  return (
    <StatementShell
      title="Sales register"
      period={registerPeriod(data)}
      emptyMessage={data.rows.length === 0 ? 'No invoices or notes in this period.' : undefined}
      body={
        <Table dense aria-label="Sales register">
          <THead>
            <Tr>
              <Th>Number</Th>
              <Th nowrap>Date</Th>
              <Th>Party</Th>
              <Th hideOnMobile>GSTIN</Th>
              <Th align="right">Taxable</Th>
              <Th align="right" hideOnMobile>
                CGST
              </Th>
              <Th align="right" hideOnMobile>
                SGST
              </Th>
              <Th align="right" hideOnMobile>
                IGST
              </Th>
              <Th align="right">Total</Th>
            </Tr>
          </THead>
          <TBody>
            {data.rows.map(r => (
              <Tr key={`${r.kind}:${r.number}`}>
                <Td>
                  <DocNumber value={r.number} />
                  {r.kind !== 'bill' && ` ${KIND[r.kind]}`}
                </Td>
                <Td nowrap>{formatDate(r.date)}</Td>
                <Td>
                  <TextLink to={`/parties/${r.partyId}`}>{r.party}</TextLink>
                </Td>
                <Td hideOnMobile mono>
                  {r.gstin || <NotAdded />}
                </Td>
                <Td align="right" mono nowrap>
                  {formatMoney(r.taxable)}
                </Td>
                <Td align="right" mono nowrap hideOnMobile>
                  {formatMoney(r.cgst)}
                </Td>
                <Td align="right" mono nowrap hideOnMobile>
                  {formatMoney(r.sgst)}
                </Td>
                <Td align="right" mono nowrap hideOnMobile>
                  {formatMoney(r.igst)}
                </Td>
                <Td align="right" mono nowrap>
                  {formatMoney(r.total)}
                </Td>
              </Tr>
            ))}
            <Tr variant="total">
              <Td>Total</Td>
              <Td />
              <Td />
              <Td hideOnMobile />
              <Td align="right" mono nowrap>
                {formatMoney(t.taxable)}
              </Td>
              <Td align="right" mono nowrap hideOnMobile>
                {formatMoney(t.cgst)}
              </Td>
              <Td align="right" mono nowrap hideOnMobile>
                {formatMoney(t.sgst)}
              </Td>
              <Td align="right" mono nowrap hideOnMobile>
                {formatMoney(t.igst)}
              </Td>
              <Td align="right" mono nowrap>
                {formatMoney(t.total)}
              </Td>
            </Tr>
          </TBody>
        </Table>
      }
    >
      <StatementSummary>
        <StatCard label="Taxable value" value={formatMoney(t.taxable)} />
        <StatCard label="Tax" value={formatMoney(t.cgst + t.sgst + t.igst)} />
        <StatCard label="Total" value={formatMoney(t.total)} tone="highlight" />
      </StatementSummary>
    </StatementShell>
  );
}
