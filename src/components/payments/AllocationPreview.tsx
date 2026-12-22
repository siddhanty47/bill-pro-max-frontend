/**
 * "Applies to": where a receipt's money goes (opening balances and bills, oldest first) and what
 * is left for later bills (it pays them when they are issued). Read-only; the rows come from the allocation preview.
 */
import { DocNumber, StatusChip, Table, TBody, Td, Th, THead, Tr } from '../ui';
import { formatDate, formatMoney } from '../../utils/format';
import { dueKey, dueName, siteName } from './allocationLabels';
import type { AllocationPreviewRow } from '../../types';

interface AllocationPreviewProps {
  rows: AllocationPreviewRow[];
  unapplied: number;
}

export function AllocationPreview({ rows, unapplied }: AllocationPreviewProps) {
  return (
    <Table dense aria-label="Applies to">
      <THead>
        <Tr>
          <Th>Pays</Th>
          <Th hideOnMobile>Site</Th>
          <Th hideOnMobile nowrap>
            Due
          </Th>
          <Th align="right">Amount</Th>
          <Th>Covers</Th>
        </Tr>
      </THead>
      <TBody>
        {rows.map(row => (
          <Tr key={dueKey(row)}>
            <Td nowrap>
              {row.kind === 'bill' ? <DocNumber value={dueName(row)} /> : dueName(row)}
            </Td>
            <Td hideOnMobile>{siteName(row.siteCode)}</Td>
            <Td hideOnMobile nowrap>
              {row.kind === 'bill' ? formatDate(row.dueDate) : ''}
            </Td>
            <Td align="right" mono>
              {formatMoney(row.amount)}
            </Td>
            <Td>
              <StatusChip
                status={row.full ? 'full' : 'part'}
                tone={row.full ? 'success' : 'warning'}
              >
                {row.full ? 'Full' : 'Part'}
              </StatusChip>
            </Td>
          </Tr>
        ))}
        {unapplied > 0 && (
          <Tr variant="total">
            <Td>Left for later bills</Td>
            <Td hideOnMobile />
            <Td hideOnMobile />
            <Td align="right" mono>
              {formatMoney(unapplied)}
            </Td>
            <Td />
          </Tr>
        )}
      </TBody>
    </Table>
  );
}
