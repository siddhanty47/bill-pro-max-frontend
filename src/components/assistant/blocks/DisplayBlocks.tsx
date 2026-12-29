import type { AssistantActionRef, AssistantDisplayBlock } from '../../../types';
import { CardBlock } from './CardBlock';
import { GuideBlock } from './GuideBlock';
import { ProgressBlock } from './ProgressBlock';
import { RunBlock } from './RunBlock';
import { StatsBlock } from './StatsBlock';
import { TableBlock } from './TableBlock';
import styles from './DisplayBlocks.module.css';

export interface DisplayBlocksProps {
  blocks: AssistantDisplayBlock[];
  onAction: (action: AssistantActionRef) => void;
  /** Busy: tool buttons are disabled (downloads stay enabled). */
  disabled: boolean;
  /** Called after an in-app link is followed (the panel closes on phones). */
  onNavigate?: () => void;
}

/**
 * A tool's display blocks in the chat. Confirm blocks are not rendered here:
 * the panel shows them with `ConfirmBlock`, wired to the pending action.
 */
export function DisplayBlocks({ blocks, onAction, disabled, onNavigate }: DisplayBlocksProps) {
  return (
    <div className={styles.blocks}>
      {blocks.map((block, i) => {
        switch (block.type) {
          case 'card':
            return (
              <CardBlock
                key={i}
                block={block}
                onAction={onAction}
                disabled={disabled}
                onNavigate={onNavigate}
              />
            );
          case 'table':
            return (
              <TableBlock
                key={i}
                block={block}
                onAction={onAction}
                disabled={disabled}
                onNavigate={onNavigate}
              />
            );
          case 'stats':
            return <StatsBlock key={i} block={block} />;
          case 'guide':
            return <GuideBlock key={i} block={block} />;
          case 'progress':
            return <ProgressBlock key={i} block={block} onNavigate={onNavigate} />;
          case 'run':
            return <RunBlock key={i} block={block} onNavigate={onNavigate} />;
          default:
            return null;
        }
      })}
    </div>
  );
}
