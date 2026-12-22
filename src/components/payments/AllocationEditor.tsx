/**
 * "Change split": one amount box per open due of the party (opening balances, then bills oldest
 * first). The boxes start from the automatic split; typing makes the payment's split hand-set.
 */
import { Button, DocNumber, Input, Notice, Spinner, Table, TBody, Td, Th, THead, Tr } from '../ui';
import { formatDate, formatMoney } from '../../utils/format';
import {
  dueKey,
  dueName,
  siteName,
  splitTotal,
  SPLIT_TOO_BIG,
  type SplitDraft,
} from './allocationLabels';
import styles from './AllocationEditor.module.css';
import type { OpenDue } from '../../types';

interface AllocationEditorProps {
  dues: OpenDue[] | undefined;
  value: SplitDraft;
  onChange: (next: SplitDraft) => void;
  /** The payment amount the split must stay within */
  amount: number;
  onAutomatic: () => void;
  disabled?: boolean;
}

export function AllocationEditor({
  dues,
  value,
  onChange,
  amount,
  onAutomatic,
  disabled,
}: AllocationEditorProps) {
  if (!dues) return <Spinner message="" />;
  const total = Math.round(splitTotal(value) * 100) / 100;
  const over = total > amount + 0.005;
  return (
    <div className={styles.editor}>
      <Table dense aria-label="Change split">
        <THead>
          <Tr>
            <Th>Pays</Th>
            <Th hideOnMobile>Site</Th>
            <Th hideOnMobile nowrap>
              Due
            </Th>
            <Th align="right">Left</Th>
            <Th align="right">Amount</Th>
          </Tr>
        </THead>
        <TBody>
          {dues.map(due => {
            const key = dueKey(due);
            const name = dueName(due);
            return (
              <Tr key={key}>
                <Td nowrap>{due.kind === 'bill' ? <DocNumber value={name} /> : name}</Td>
                <Td hideOnMobile>{siteName(due.siteCode)}</Td>
                <Td hideOnMobile nowrap>
                  {due.kind === 'bill' ? formatDate(due.dueDate) : ''}
                </Td>
                <Td align="right" mono>
                  {formatMoney(due.left)}
                </Td>
                <Td align="right">
                  <Input
                    mono
                    className={styles.amount}
                    type="number"
                    step="0.01"
                    min="0"
                    inputMode="decimal"
                    autoComplete="off"
                    aria-label={`Amount for ${name}`}
                    value={value[key] ?? ''}
                    disabled={disabled}
                    onChange={e => onChange({ ...value, [key]: e.target.value })}
                  />
                </Td>
              </Tr>
            );
          })}
        </TBody>
      </Table>
      <div className={styles.footer}>
        <span>
          Assigned <span className="mono">{formatMoney(total)}</span> of{' '}
          <span className="mono">{formatMoney(amount || 0)}</span>
        </span>
        <Button variant="ghost" size="sm" onClick={onAutomatic} disabled={disabled}>
          Back to automatic
        </Button>
      </div>
      {over && <Notice tone="danger">{SPLIT_TOO_BIG}</Notice>}
    </div>
  );
}
