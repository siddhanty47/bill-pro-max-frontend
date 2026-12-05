import { Fragment } from 'react';
import type { MaterialOnRentData, RentRow } from '../../../types';
import { FULL_DATE, formatDate } from '../../../utils/format';
import { stockTone } from '../../../utils/stock';
import { Table, TBody, Td, Th, THead, TextLink, Tr } from '../../ui';
import { StatementShell } from '../../statements/StatementShell';
import { NegativeStockNotice } from '../../stock/NegativeStockNotice';

const qty = (n: number): string => n.toLocaleString('en-IN');

/** Rows of one group, in server order */
function groupRows(rows: RentRow[], byItem: boolean) {
  const groups = new Map<string, { key: string; rows: RentRow[] }>();
  for (const r of rows) {
    const key = byItem ? r.itemId : r.partyId;
    const g = groups.get(key) ?? { key, rows: [] };
    g.rows.push(r);
    groups.set(key, g);
  }
  return [...groups.values()];
}

/** Material on rent as of a day, grouped by item (party, site) or by party (site, item) */
export function MaterialOnRentPreview({ data }: { data: MaterialOnRentData }) {
  const byItem = data.groupBy === 'item';
  const filters = [data.filters.item, data.filters.party, data.filters.siteCode]
    .filter(Boolean)
    .join(' · ');
  const party = (r: RentRow) => (
    <TextLink to={`/parties/${r.partyId}`}>
      {r.partyName} ({r.partyCode})
    </TextLink>
  );
  const item = (r: RentRow) => (
    <TextLink to={`/inventory/${r.itemId}`}>
      {r.itemName} ({r.itemCode})
    </TextLink>
  );
  return (
    <StatementShell
      title="Material on rent"
      period={[`As of ${formatDate(data.asOf, FULL_DATE)}`, filters].filter(Boolean).join(' · ')}
      emptyMessage={data.rows.length === 0 ? 'Nothing on rent.' : undefined}
      body={
        <>
          <NegativeStockNotice quantities={data.rows.map(r => r.quantity)} />
          <Table dense aria-label="Material on rent">
            <THead>
              <Tr>
                <Th>{byItem ? 'Party' : 'Site'}</Th>
                <Th>{byItem ? 'Site' : 'Item'}</Th>
                <Th align="right">Qty</Th>
              </Tr>
            </THead>
            <TBody>
              {groupRows(data.rows, byItem).map(g => (
                <Fragment key={g.key}>
                  <Tr variant="total">
                    <Td colSpan={3}>{byItem ? item(g.rows[0]) : party(g.rows[0])}</Td>
                  </Tr>
                  {g.rows.map(r => (
                    <Tr key={`${r.partyId}|${r.siteCode}|${r.itemId}`}>
                      <Td>{byItem ? party(r) : <span className="mono">{r.siteCode}</span>}</Td>
                      <Td>{byItem ? <span className="mono">{r.siteCode}</span> : item(r)}</Td>
                      <Td align="right" mono tone={stockTone(r.quantity)}>
                        {qty(r.quantity)}
                      </Td>
                    </Tr>
                  ))}
                </Fragment>
              ))}
              <Tr variant="total">
                <Td colSpan={2}>Total on rent</Td>
                <Td align="right" mono>
                  {qty(data.totalQuantity)}
                </Td>
              </Tr>
            </TBody>
          </Table>
        </>
      }
    />
  );
}
