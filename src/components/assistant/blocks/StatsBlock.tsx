import { SummaryStrip } from '../../ui';
import type { AssistantDisplayBlock } from '../../../types';
import { ValueText } from './ValueText';

/**
 * A few headline numbers (opening, debits, credits, closing). The kit strip wraps
 * to two columns at chat width and keeps long amounts from overflowing.
 */
export function StatsBlock({
  block,
}: {
  block: Extract<AssistantDisplayBlock, { type: 'stats' }>;
}) {
  return (
    <SummaryStrip
      items={block.items.map(item => ({
        label: item.label,
        value: <ValueText value={item.value} />,
      }))}
    />
  );
}
