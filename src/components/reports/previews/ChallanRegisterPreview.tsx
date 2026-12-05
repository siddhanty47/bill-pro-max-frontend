import type { ChallanRegisterData } from '../../../types';
import { formatDate, formatMoney } from '../../../utils/format';
import { DocNumber, NotAdded, StatCard, Table, TBody, Td, Th, THead, TextLink, Tr } from '../../ui';
import { StatementShell, StatementSummary } from '../../statements/StatementShell';
import { registerPeriod } from './registerPeriod';

const qty = (n: number): string => n.toLocaleString('en-IN');

/** Confirmed challans in a period */
export function ChallanRegisterPreview({ data }: { data: ChallanRegisterData }) {
  const t = data.totals;
  const only = data.challanType
    ? ` · ${data.challanType === 'delivery' ? 'Deliveries' : 'Returns'}`
    : '';
  return (
    <StatementShell
      summary={
        <StatementSummary>
          <StatCard label="Delivered" value={qty(t.delivered)} />
          <StatCard label="Returned" value={qty(t.returned)} />
          <StatCard label="Damaged / short" value={qty(t.damaged)} />
          <StatCard label="Charges" value={formatMoney(t.charges)} />
        </StatementSummary>
      }
      title="Challan register"
      period={`${registerPeriod(data)}${only}`}
      emptyMessage={data.rows.length === 0 ? 'No confirmed challans in this period.' : undefined}
      body={
        <Table dense aria-label="Challan register">
          <THead>
            <Tr>
              <Th>Number</Th>
              <Th>Type</Th>
              <Th nowrap>Date</Th>
              <Th>Party</Th>
              <Th align="right">Qty</Th>
              <Th align="right" hideOnMobile>
                Damaged
              </Th>
              <Th hideOnMobile>Vehicle</Th>
              <Th hideOnMobile>Transporter</Th>
              <Th align="right" hideOnMobile>
                Charges
              </Th>
            </Tr>
          </THead>
          <TBody>
            {data.rows.map(r => (
              <Tr key={r.challanId}>
                <Td nowrap>
                  <DocNumber value={r.number} to={`/challans/${r.challanId}`} />
                </Td>
                <Td>{r.type === 'delivery' ? 'Delivery' : 'Return'}</Td>
                <Td nowrap>{formatDate(r.date)}</Td>
                <Td>
                  <TextLink to={`/parties/${r.partyId}`}>{r.party}</TextLink>
                  {r.siteCode && ` · ${r.siteCode}`}
                </Td>
                <Td align="right" mono>
                  {qty(r.quantity)}
                </Td>
                <Td align="right" mono hideOnMobile>
                  {qty(r.damaged)}
                </Td>
                <Td hideOnMobile mono>
                  {r.vehicle || <NotAdded />}
                </Td>
                <Td hideOnMobile>{r.transporter || <NotAdded />}</Td>
                <Td align="right" mono nowrap hideOnMobile>
                  {formatMoney(r.charges)}
                </Td>
              </Tr>
            ))}
          </TBody>
        </Table>
      }
    />
  );
}
