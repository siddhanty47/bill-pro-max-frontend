import { Button, type ButtonVariant } from '../../ui';
import type { AssistantActionRef } from '../../../types';
import styles from './DisplayBlocks.module.css';

export interface ActionButtonsProps {
  actions?: AssistantActionRef[];
  onAction: (action: AssistantActionRef) => void;
  /** A turn is running or a write is pending: tool buttons wait, downloads don't. */
  disabled: boolean;
}

function variantOf(action: AssistantActionRef): ButtonVariant {
  if (action.kind === 'tool' && action.tone) return action.tone;
  return 'secondary';
}

/** The buttons under a card or in a table row. Renders nothing when there are none. */
export function ActionButtons({ actions, onAction, disabled }: ActionButtonsProps) {
  if (!actions?.length) return null;
  return (
    <div className={styles.actions}>
      {actions.map((action, i) => (
        <Button
          key={`${action.kind}-${action.label}-${i}`}
          size="sm"
          variant={variantOf(action)}
          disabled={action.kind === 'tool' && disabled}
          onClick={() => onAction(action)}
        >
          {action.label}
        </Button>
      ))}
    </div>
  );
}
