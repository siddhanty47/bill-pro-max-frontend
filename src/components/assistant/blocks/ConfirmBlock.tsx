import { Button, Card, StatusChip } from '../../ui';
import { DetailField } from '../../DetailPageShell';
import type { AssistantDisplayBlock } from '../../../types';
import type { ConfirmOutcome } from '../useAssistantTurn';
import { ValueText } from './ValueText';
import styles from './DisplayBlocks.module.css';

export interface ConfirmBlockProps {
  block: Extract<AssistantDisplayBlock, { type: 'confirm' }>;
  onConfirm: () => void;
  onCancel: () => void;
  disabled: boolean;
  /** Set once the write was answered (confirmed, cancelled or failed): the card collapses to its title and outcome. */
  outcome?: ConfirmOutcome;
}

/** What a write will do, with Confirm / Cancel. Nothing is saved until Confirm. */
export function ConfirmBlock({ block, onConfirm, onCancel, disabled, outcome }: ConfirmBlockProps) {
  if (outcome) {
    return (
      <Card
        title={block.title}
        padded={false}
        actions={
          <StatusChip status={outcome} tone={outcome === 'cancelled' ? 'neutral' : undefined} />
        }
      />
    );
  }
  return (
    <Card title={block.title}>
      {block.fields.length > 0 && (
        <div className={styles.fields}>
          {block.fields.map((f, i) => (
            <DetailField
              key={`${f.label}-${i}`}
              label={f.label}
              value={<ValueText value={f.value} />}
            />
          ))}
        </div>
      )}
      <div className={styles.footer}>
        <div className={styles.actions}>
          <Button size="sm" onClick={onCancel} disabled={disabled}>
            Cancel
          </Button>
          <Button size="sm" variant="primary" onClick={onConfirm} disabled={disabled}>
            Confirm
          </Button>
        </div>
      </div>
    </Card>
  );
}
