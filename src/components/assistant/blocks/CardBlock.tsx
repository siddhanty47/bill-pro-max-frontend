import { Card, StatusChip } from '../../ui';
import { DetailField } from '../../DetailPageShell';
import type { AssistantActionRef, AssistantDisplayBlock } from '../../../types';
import { ActionButtons } from './ActionButtons';
import { BlockLink } from './BlockLink';
import { ValueText } from './ValueText';
import styles from './DisplayBlocks.module.css';

export interface CardBlockProps {
  block: Extract<AssistantDisplayBlock, { type: 'card' }>;
  onAction: (action: AssistantActionRef) => void;
  disabled: boolean;
  onNavigate?: () => void;
}

/** One record (a bill, a party's dues, a saved challan): fields, an open link, buttons. */
export function CardBlock({ block, onAction, disabled, onNavigate }: CardBlockProps) {
  const hasFooter = Boolean(block.link) || Boolean(block.actions?.length);
  return (
    <Card
      title={block.title}
      subtitle={block.subtitle}
      actions={block.status && <StatusChip status={block.status.value} />}
    >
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
      {hasFooter && (
        <div className={styles.footer}>
          {block.link && (
            <BlockLink to={block.link.to} onNavigate={onNavigate}>
              {block.link.label}
            </BlockLink>
          )}
          <ActionButtons actions={block.actions} onAction={onAction} disabled={disabled} />
        </div>
      )}
    </Card>
  );
}
