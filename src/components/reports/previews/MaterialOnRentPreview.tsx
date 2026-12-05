import { Fragment } from 'react';
import type { MaterialOnRentData, RentRow } from '../../../types';
import { FULL_DATE, formatDate } from '../../../utils/format';
import { stockTone } from '../../../utils/stock';
import { ScrollArea, Table, TBody, Td, Th, THead, TextLink, Tr } from '../../ui';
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

/** Party × item: one row per party and site, one column per item (by code), totals both ways */
function RentMatrix({ rows, total }: { rows: RentRow[]; total: number }) {
  const items = new Map<string, RentRow>();
  const lines = new Map<string, { first: RentRow; qty: Map<string, number> }>();
  for (const r of rows) {
    if (!items.has(r.itemId)) items.set(r.itemId, r);
    const key = `${r.partyId}|${r.siteCode}`;
    const line = lines.get(key) ?? { first: r, qty: new Map<string, number>() };
    line.qty.set(r.itemId, (line.qty.get(r.itemId) ?? 0) + r.quantity);
    lines.set(key, line);
  }
  const cols = [...items.values()].sort((a, b) =>
    a.itemCode.localeCompare(b.itemCode, 'en', { numeric: true })
  );
  const sum = (values: number[]) => values.reduce((n, q) => n + q, 0);
  return (
    <ScrollArea label="Material on rent, party by item">
      <Table dense aria-label="Material on rent">
        <THead>
          <Tr>
            <Th>Party</Th>
            <Th>Site</Th>
            {cols.map(c => (
              <Th key={c.itemId} align="right" nowrap>
                <TextLink to={`/inventory/${c.itemId}`}>{c.itemName}</TextLink>
              </Th>
            ))}
            <Th align="right">Total</Th>
          </Tr>
        </THead>
        <TBody>
          {[...lines.entries()].map(([key, line]) => (
            <Tr key={key}>
              <Td>
                <TextLink to={`/parties/${line.first.partyId}`}>
                  {line.first.partyName} ({line.first.partyCode})
                </TextLink>
              </Td>
              <Td mono>{line.first.siteCode}</Td>
              {cols.map(c => {
                const q = line.qty.get(c.itemId);
                return (
                  <Td key={c.itemId} align="right" mono tone={q ? stockTone(q) : undefined}>
                    {q ? qty(q) : ''}
                  </Td>
                );
              })}
              <Td align="right" mono>
                {qty(sum([...line.qty.values()]))}
              </Td>
            </Tr>
          ))}
          <Tr variant="total">
            <Td colSpan={2}>Total on rent</Td>
            {cols.map(c => (
              <Td key={c.itemId} align="right" mono>
                {qty(sum(rows.filter(r => r.itemId === c.itemId).map(r => r.quantity)))}
              </Td>
            ))}
            <Td align="right" mono>
              {qty(total)}
            </Td>
          </Tr>
        </TBody>
      </Table>
    </ScrollArea>
  );
}

/**
 * Material on rent as of a day, grouped by item (party, site), by party (site, item) or as a
 * party × item matrix
 */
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
          {data.groupBy === 'matrix' ? (
            <RentMatrix rows={data.rows} total={data.totalQuantity} />
          ) : (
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
          )}
        </>
      }
    />
  );
}
