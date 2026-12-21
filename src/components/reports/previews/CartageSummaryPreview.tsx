import type { CartageSummaryData } from '../../../types';
import { formatMoney } from '../../../utils/format';
import { StatCard, Table, TBody, Td, Th, THead, Tr } from '../../ui';
import { StatementShell, StatementSummary } from '../../statements/StatementShell';
import { registerPeriod } from './registerPeriod';

const FIRST = {
  party: 'Party',
  site: 'Party & site',
  transporter: 'Transporter',
  vehicle: 'Vehicle',
} as const;

/** Cartage, loading, unloading and other charges per group */
export function CartageSummaryPreview({ data }: { data: CartageSummaryData }) {
  const t = data.totals;
  return (
    <StatementShell
      summary={
        <StatementSummary>
          <StatCard label="Challans with charges" value={t.challans.toLocaleString('en-IN')} />
          <StatCard label="Total charges" value={formatMoney(t.total)} tone="highlight" />
        </StatementSummary>
      }
      title="Cartage summary"
      period={`${registerPeriod(data)} · by ${FIRST[data.groupBy].toLowerCase()}`}
      emptyMessage={data.rows.length === 0 ? 'No cartage in this period.' : undefined}
      body={
        <Table dense aria-label="Cartage summary">
          <THead>
            <Tr>
              <Th>{FIRST[data.groupBy]}</Th>
              <Th align="right">Challans</Th>
              <Th align="right" hideOnMobile>
                Cartage
              </Th>
              <Th align="right" hideOnMobile>
                Loading
              </Th>
              <Th align="right" hideOnMobile>
                Unloading
              </Th>
              <Th align="right" hideOnMobile>
                Other
              </Th>
              <Th align="right">Total</Th>
            </Tr>
          </THead>
          <TBody>
            {[...data.rows, { ...t, key: '~total', label: 'Total' }].map(r => (
              <Tr key={r.key} variant={r.key === '~total' ? 'total' : undefined}>
                <Td mono={data.groupBy === 'vehicle' && r.key !== '~total'}>{r.label}</Td>
                <Td align="right" mono>
                  {r.challans.toLocaleString('en-IN')}
                </Td>
                <Td align="right" mono nowrap hideOnMobile>
                  {formatMoney(r.cartage)}
                </Td>
                <Td align="right" mono nowrap hideOnMobile>
                  {formatMoney(r.loading)}
                </Td>
                <Td align="right" mono nowrap hideOnMobile>
                  {formatMoney(r.unloading)}
                </Td>
                <Td align="right" mono nowrap hideOnMobile>
                  {formatMoney(r.other ?? 0)}
                </Td>
                <Td align="right" mono nowrap>
                  {formatMoney(r.total)}
                </Td>
              </Tr>
            ))}
          </TBody>
        </Table>
      }
    />
  );
}
