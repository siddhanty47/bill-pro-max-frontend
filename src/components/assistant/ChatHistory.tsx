/**
 * @file ChatHistory
 * @description AI mode's left panel and the phone's chat drawer: "New chat" and the user's past conversations in this
 * business (newest first, grouped by day). A row reopens that chat, also while the
 * open one works. The open conversation is marked.
 */
import { Button, EmptyState, SkeletonRows } from '../ui';
import { useListAssistantConversationsQuery } from '../../api/assistantApi';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import { useAssistantChat } from './assistantChatContext';
import { groupConversations } from './conversationGroups';
import styles from './ChatHistory.module.css';

export interface ChatHistoryProps {
  /** Called after New chat or a conversation is chosen (the phone drawer closes). */
  onPick?: () => void;
}

export default function ChatHistory({ onPick }: ChatHistoryProps) {
  const { currentBusinessId } = useCurrentBusiness();
  const { conversationId, newChat, loadConversation } = useAssistantChat();
  const { data = [], isLoading } = useListAssistantConversationsQuery(currentBusinessId ?? '', {
    skip: !currentBusinessId,
  });
  const groups = groupConversations(data);

  return (
    <div className={styles.history}>
      <div className={styles.top}>
        <Button
          icon="plus"
          size="sm"
          onClick={() => {
            newChat();
            onPick?.();
          }}
          className={styles.newChat}
        >
          New chat
        </Button>
      </div>
      <nav aria-label="Chat history" className={styles.list}>
        {isLoading && <SkeletonRows message="Loading chats…" />}
        {!isLoading && groups.length === 0 && <EmptyState title="No chats yet" />}
        {groups.map(group => (
          <section key={group.label} className={styles.group}>
            <h2 className={styles.groupLabel}>{group.label}</h2>
            <ul>
              {group.items.map(c => (
                <li key={c._id}>
                  <button
                    type="button"
                    className={styles.row}
                    aria-current={c._id === conversationId ? 'true' : undefined}
                    onClick={() => {
                      void loadConversation(c._id);
                      onPick?.();
                    }}
                  >
                    {c.channel === 'whatsapp' && <span className={styles.mark}>WhatsApp</span>}
                    {c.title?.trim() || 'Untitled chat'}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </nav>
    </div>
  );
}
