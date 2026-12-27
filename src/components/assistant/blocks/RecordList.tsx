import { useState } from 'react';
import type { AssistantActionRef, AssistantDisplayBlock } from '../../../types';
import { Button, Card, DocNumber, Icon, StatusChip } from '../../ui';
import { BlockLink } from './BlockLink';
import { DisplayBlocks } from './DisplayBlocks';
import styles from './DisplayBlocks.module.css';

type CardData = Extract<AssistantDisplayBlock, { type: 'card' }>;

export interface RecordListProps {
  /** Each record's blocks; the first is its card */
  records: { id: string; blocks: AssistantDisplayBlock[] }[];
  onAction: (action: AssistantActionRef) => void;
  disabled: boolean;
  onNavigate?: () => void;
}

/** Rows shown before "Show all" */
const FIRST_ROWS = 5;

const cardOf = (blocks: AssistantDisplayBlock[]) => blocks[0] as CardData;

/** "Return challan (22)" when they are all alike, else "22 records". */
function listTitle(cards: CardData[]): string {
  const same = cards.every(c => c.title === cards[0].title);
  return same ? `${cards[0].title} (${cards.length})` : `${cards.length} records`;
}

/**
 * Many record cards of one answer (e.g. 22 edited challans) as one card with a line each: tap a
 * line for the full card, or Open to go to the record.
 */
export function RecordList({ records, onAction, disabled, onNavigate }: RecordListProps) {
  const [all, setAll] = useState(false);
  const cards = records.map(r => cardOf(r.blocks));
  const shown = all ? records : records.slice(0, FIRST_ROWS);

  return (
    <Card title={listTitle(cards)}>
      <ul className={styles.records}>
        {shown.map(({ id, blocks }) => {
          const card = cardOf(blocks);
          const number = card.fields.find(f => f.value.kind === 'docNumber')?.value.value;
          return (
            <li key={id} className={styles.record}>
              <details className={styles.recordDetails}>
                <summary className={styles.recordSummary}>
                  <Icon name="chevron-right" size={14} />
                  <span className={styles.recordName}>
                    {number ? <DocNumber value={String(number)} wrap /> : card.title}
                  </span>
                  {card.subtitle && <span className={styles.recordSub}>{card.subtitle}</span>}
                  {card.status && <StatusChip status={card.status.value} />}
                </summary>
                <DisplayBlocks
                  blocks={blocks}
                  onAction={onAction}
                  disabled={disabled}
                  onNavigate={onNavigate}
                />
              </details>
              {card.link && (
                <span className={styles.recordLink}>
                  <BlockLink to={card.link.to} onNavigate={onNavigate}>
                    Open
                  </BlockLink>
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {records.length > shown.length && (
        <Button size="sm" onClick={() => setAll(true)}>
          Show all {records.length}
        </Button>
      )}
    </Card>
  );
}
