/**
 * @file conversationGroups
 * @description Chat history grouped by the local day it was last updated: Today, Yesterday,
 * Previous 7 days, Older. Keeps the list's order; empty groups are left out.
 */
import type { AssistantConversationSummary } from '../../types';

export interface ConversationGroup {
  label: string;
  items: AssistantConversationSummary[];
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function groupConversations(
  list: AssistantConversationSummary[],
  now: Date = new Date()
): ConversationGroup[] {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const groups: ConversationGroup[] = [
    { label: 'Today', items: [] },
    { label: 'Yesterday', items: [] },
    { label: 'Previous 7 days', items: [] },
    { label: 'Older', items: [] },
  ];
  for (const c of list) {
    const t = new Date(c.updatedAt).getTime();
    const index = t >= today ? 0 : t >= today - DAY_MS ? 1 : t >= today - 7 * DAY_MS ? 2 : 3;
    groups[index].items.push(c);
  }
  return groups.filter(g => g.items.length > 0);
}
