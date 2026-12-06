import { Card, NotAdded, Table, TBody, Td, Th, THead, TextLink, Tr } from '../../ui';
import type { AssistantActionRef, AssistantDisplayBlock, AssistantValueKind } from '../../../types';
import { ActionButtons } from './ActionButtons';
import { ValueText } from './ValueText';
import styles from './DisplayBlocks.module.css';

type TableBlockT = Extract<AssistantDisplayBlock, { type: 'table' }>;

export interface TableBlockProps {
  block: TableBlockT;
  onAction: (action: AssistantActionRef) => void;
  disabled: boolean;
  onNavigate?: () => void;
}

const NOWRAP_KINDS = new Set<AssistantValueKind>(['money', 'qty', 'date', 'code', 'docNumber']);

/** The list's full size when the backend sent a numeric `total`. */
function totalCount(block: TableBlockT): number | null {
  const raw = block.total?.value.value;
  const n = typeof raw === 'number' ? raw : Number(raw);
  return raw !== null && raw !== undefined && raw !== '' && Number.isFinite(n) ? n : null;
}

/**
 * Up to 10 rows of a list (parties, overdue bills, challans). The first cell links
 * to the row's record; "Showing N of total" + the list link when there are more.
 */
export function TableBlock({ block, onAction, disabled, onNavigate }: TableBlockProps) {
  const total = totalCount(block);
  const hasMore = total !== null && total > block.rows.length;
  const hasActions = block.rows.some(r => r.actions?.length);

  return (
    <div className={styles.tableBlock}>
      <Card title={block.title} padded={false}>
        <Table aria-label={block.title ? undefined : 'Results'}>
          <THead>
            <Tr>
              {block.columns.map(col => (
                <Th key={col.key} align={col.align === 'end' ? 'right' : 'left'} nowrap>
                  {col.label}
                </Th>
              ))}
              {hasActions && <Th align="right" aria-label="Actions" />}
            </Tr>
          </THead>
          <TBody>
            {block.rows.map((row, i) => (
              <Tr key={row.link?.to ?? i}>
                {block.columns.map((col, c) => {
                  const value = (
                    <ValueText value={{ kind: col.kind, value: row.cells[col.key] ?? null }} />
                  );
                  const isEmpty = row.cells[col.key] === null || row.cells[col.key] === undefined;
                  return (
                    <Td
                      key={col.key}
                      align={col.align === 'end' ? 'right' : 'left'}
                      nowrap={NOWRAP_KINDS.has(col.kind)}
                    >
                      {c === 0 && row.link ? (
                        <TextLink to={row.link.to} onClick={onNavigate}>
                          {isEmpty ? row.link.label : value}
                        </TextLink>
                      ) : (
                        value
                      )}
                    </Td>
                  );
                })}
                {hasActions && (
                  <Td align="right" nowrap>
                    <ActionButtons actions={row.actions} onAction={onAction} disabled={disabled} />
                  </Td>
                )}
              </Tr>
            ))}
            {block.rows.length === 0 && (
              <Tr>
                <Td colSpan={block.columns.length + (hasActions ? 1 : 0)}>
                  <NotAdded>Nothing found</NotAdded>
                </Td>
              </Tr>
            )}
          </TBody>
        </Table>
      </Card>
      {(hasMore || block.moreLink) && (
        <div className={styles.more}>
          {hasMore && (
            <span className={styles.muted}>
              Showing <span className="mono">{block.rows.length}</span> of{' '}
              <span className="mono">{total}</span>
            </span>
          )}
          {block.moreLink && (
            <TextLink to={block.moreLink.to} onClick={onNavigate}>
              {block.moreLink.label}
            </TextLink>
          )}
        </div>
      )}
    </div>
  );
}
