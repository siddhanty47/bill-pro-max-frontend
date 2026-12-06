import { Card, TextLink } from '../../ui';
import type { AssistantDisplayBlock } from '../../../types';

/** A help article on billpromax.com: opens in a new tab. */
export function GuideBlock({
  block,
}: {
  block: Extract<AssistantDisplayBlock, { type: 'guide' }>;
}) {
  return (
    <Card title={block.title} subtitle={block.description}>
      <TextLink to={block.url} target="_blank" rel="noopener noreferrer">
        Open guide
      </TextLink>
    </Card>
  );
}
