import type { StockSummaryData } from '../../../types';
import { FULL_DATE, formatDate } from '../../../utils/format';
import { stockTone } from '../../../utils/stock';
import { StatCard, Table, TBody, Td, Th, THead, TextLink, Tr } from '../../ui';
import { StatementShell, StatementSummary } from '../../statements/StatementShell';

const qty = (n: number): string => n.toLocaleString('en-IN');

/** Stock summary: every active item now */
export function StockSummaryPreview({ data }: { data: StockSummaryData }) {
  const t = data.totals;
  return (
    <StatementShell
      summary={
        <StatementSummary>
          <StatCard label="Owned" value={qty(t.owned)} />
          <StatCard label="On rent" value={qty(t.onRent)} />
          <StatCard label="In yard" value={qty(t.inYard)} />
        </StatementSummary>
      }
      title="Stock summary"
      period={`As of ${formatDate(data.asOf, FULL_DATE)}${data.category ? ` · ${data.category}` : ''}`}
      emptyMessage={data.items.length === 0 ? 'No items.' : undefined}
      body={
        <Table dense aria-label="Stock summary">
          <THead>
            <Tr>
              <Th>Item</Th>
              <Th hideOnMobile>Category</Th>
              <Th align="right">Owned</Th>
              <Th align="right">On rent</Th>
              <Th align="right">In yard</Th>
              <Th align="right">Damaged (12 mo)</Th>
              <Th align="right">Lost (12 mo)</Th>
            </Tr>
          </THead>
          <TBody>
            {data.items.map(i => (
              <Tr key={i.itemId}>
                <Td>
                  <TextLink to={`/inventory/${i.itemId}`}>{i.name}</TextLink>{' '}
                  <span className="mono">{i.code}</span>
                </Td>
                <Td hideOnMobile>{i.category}</Td>
                <Td align="right" mono>
                  {qty(i.owned)}
                </Td>
                <Td align="right" mono tone={stockTone(i.onRent)}>
                  {qty(i.onRent)}
                </Td>
                <Td align="right" mono tone={i.inYard < 0 ? 'negative' : undefined}>
                  {qty(i.inYard)}
                </Td>
                <Td align="right" mono>
                  {qty(i.damaged)}
                </Td>
                <Td align="right" mono>
                  {qty(i.lost)}
                </Td>
              </Tr>
            ))}
            <Tr variant="total">
              <Td>Total</Td>
              <Td hideOnMobile />
              <Td align="right" mono>
                {qty(t.owned)}
              </Td>
              <Td align="right" mono>
                {qty(t.onRent)}
              </Td>
              <Td align="right" mono>
                {qty(t.inYard)}
              </Td>
              <Td align="right" mono>
                {qty(t.damaged)}
              </Td>
              <Td align="right" mono>
                {qty(t.lost)}
              </Td>
            </Tr>
          </TBody>
        </Table>
      }
    />
  );
}
