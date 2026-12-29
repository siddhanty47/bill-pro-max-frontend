import { Button, Card, StatusChip } from '../../ui';
import type { AssistantDraftBlock } from '../../../types';
import type { ConfirmOutcome } from '../useAssistantTurn';
import styles from './DisplayBlocks.module.css';

/** Props every draft form takes (see `DraftBlock`). */
export interface DraftFormProps {
  block: AssistantDraftBlock;
  /** Save with the edited tool input (sent as the confirm override for the call). */
  onSave: (values: Record<string, unknown>) => void;
  onCancel: () => void;
  disabled: boolean;
}

/** An answered draft: its title and the outcome chip. */
export function AnsweredDraft({ title, outcome }: { title: string; outcome: ConfirmOutcome }) {
  return (
    <Card
      title={title}
      padded={false}
      actions={
        <StatusChip
          status={outcome}
          tone={outcome === 'cancelled' || outcome === 'replaced' ? 'neutral' : undefined}
        />
      }
    />
  );
}

/** Cancel / Save row at the bottom of a draft form. */
export function DraftFooter({
  saveLabel,
  onCancel,
  disabled,
}: {
  saveLabel: string;
  onCancel: () => void;
  disabled: boolean;
}) {
  return (
    <div className={styles.footer}>
      <div className={styles.actions}>
        <Button size="sm" onClick={onCancel} disabled={disabled}>
          Cancel
        </Button>
        <Button size="sm" variant="primary" type="submit" disabled={disabled} data-answer="yes">
          {saveLabel}
        </Button>
      </div>
    </div>
  );
}
