import { describe, expect, it } from 'vitest';
import { groupConversations } from './conversationGroups';
import type { AssistantConversationSummary } from '../../types';

const at = (id: string, updatedAt: Date): AssistantConversationSummary => ({
  _id: id,
  title: id,
  createdAt: updatedAt.toISOString(),
  updatedAt: updatedAt.toISOString(),
});

describe('groupConversations', () => {
  it('groupConversations buckets by local day', () => {
    const now = new Date(2026, 11, 11, 10, 0);
    const groups = groupConversations(
      [
        at('today', new Date(2026, 11, 11, 9, 0)),
        at('yesterday', new Date(2026, 11, 10, 23, 0)),
        at('week', new Date(2026, 11, 6, 12, 0)),
        at('old', new Date(2026, 10, 1, 12, 0)),
      ],
      now
    );
    expect(groups.map(g => [g.label, g.items.map(i => i._id)])).toEqual([
      ['Today', ['today']],
      ['Yesterday', ['yesterday']],
      ['Previous 7 days', ['week']],
      ['Older', ['old']],
    ]);
  });

  it('omits empty groups and keeps order', () => {
    const now = new Date(2026, 11, 11, 10, 0);
    const groups = groupConversations(
      [at('a', new Date(2026, 11, 11, 9, 0)), at('b', new Date(2026, 11, 11, 8, 0))],
      now
    );
    expect(groups).toHaveLength(1);
    expect(groups[0].items.map(i => i._id)).toEqual(['a', 'b']);
  });
});
