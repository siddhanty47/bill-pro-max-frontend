import { Card, TextLink } from '../../ui';
import type { AssistantDisplayBlock } from '../../../types';
import { isDocsUrl } from '../linkPolicy';

/** A help article on billpromax.com/docs: opens in a new tab. Any other URL is plain text. */
export function GuideBlock({
  block,
}: {
  block: Extract<AssistantDisplayBlock, { type: 'guide' }>;
}) {
  return (
    <Card title={block.title} subtitle={block.description}>
      {isDocsUrl(block.url) ? (
        <TextLink to={block.url} target="_blank" rel="noopener noreferrer">
          Open guide
        </TextLink>
      ) : (
        'Open guide'
      )}
    </Card>
  );
}
