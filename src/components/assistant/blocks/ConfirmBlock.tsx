import { useState } from 'react';
import { Button, Card, Field, StatusChip, Textarea } from '../../ui';
import { DetailField } from '../../DetailPageShell';
import type { AssistantDisplayBlock } from '../../../types';
import type { ConfirmOutcome } from '../useAssistantTurn';
import { BillsTouched } from './BillsTouched';
import { RunRecords } from './RunRecords';
import { ValueText } from './ValueText';
import styles from './DisplayBlocks.module.css';

export interface ConfirmBlockProps {
  block: Extract<AssistantDisplayBlock, { type: 'confirm' }>;
  /** `reason`: given when the change touches an issued bill. */
  onConfirm: (reason?: string) => void;
  onCancel: () => void;
  disabled: boolean;
  /** Set once the write was answered (confirmed, cancelled or failed): the card collapses to its title and outcome. */
  outcome?: ConfirmOutcome;
}

/**
 * What a write will do, with Confirm / Cancel. Nothing is saved until Confirm. A change to many
 * records says the change once and keeps the records a tap away.
 */
export function ConfirmBlock({ block, onConfirm, onCancel, disabled, outcome }: ConfirmBlockProps) {
  const { run } = block;
  const [reason, setReason] = useState(run?.reason ?? '');
  const [submitted, setSubmitted] = useState(false);

  if (outcome) {
    return (
      <Card
        title={block.title}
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

  const many = !!run && run.records.length > 1;
  const asksReason = !!run?.needsReason;
  const danger = run?.tone === 'danger';
  const confirm = () => {
    setSubmitted(true);
    if (asksReason && !reason.trim()) return;
    onConfirm(asksReason ? reason.trim() : undefined);
  };

  return (
    <Card title={block.title} subtitle={many ? run.summary : undefined}>
      {!many && block.fields.length > 0 && (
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
      {many && (
        <RunRecords
          title={`${run.records.length} records`}
          records={run.records.map((r, i) => ({
            key: `${i}`,
            label: r.label,
            link: r.link,
            note: r.summary,
          }))}
        />
      )}
      {run && run.leftOut.length > 0 && (
        <RunRecords
          title={`${run.leftOut.length} left out`}
          records={run.leftOut.map((r, i) => ({ key: `${i}`, label: r.label, note: r.reason }))}
        />
      )}
      {asksReason && (
        <div className={styles.draft}>
          <BillsTouched run={run} />
          <Field
            label="Reason"
            required
            error={submitted && !reason.trim() ? 'Enter a reason' : undefined}
          >
            <Textarea
              rows={2}
              maxLength={500}
              value={reason}
              onChange={e => setReason(e.target.value)}
            />
          </Field>
        </div>
      )}
      <div className={styles.footer}>
        <div className={styles.actions}>
          <Button size="sm" onClick={onCancel} disabled={disabled}>
            {danger ? 'Keep as is' : 'Cancel'}
          </Button>
          <Button
            size="sm"
            variant={danger ? 'danger' : 'primary'}
            onClick={confirm}
            disabled={disabled}
            data-answer="yes"
          >
            Confirm
          </Button>
        </div>
      </div>
    </Card>
  );
}
