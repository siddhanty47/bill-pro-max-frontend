import { IconButton } from '../ui';
import type { QueuedMessage } from './useMessageQueue';
import styles from './MessageQueue.module.css';

export interface MessageQueueProps {
  items: QueuedMessage[];
  /** Why they wait: the assistant works, it asked something, or it was stopped. */
  waitsFor: 'turn' | 'answer' | 'user';
  onSendNow: (id: number) => void;
  onEdit: (id: number) => void;
  onRemove: (id: number) => void;
}

const TITLES: Record<MessageQueueProps['waitsFor'], string> = {
  turn: 'Up next',
  answer: 'Up next, after you answer',
  user: 'On hold',
};

const photos = (n: number) => (n === 1 ? '1 photo' : `${n} photos`);

/** Messages waiting their turn, inside the message box: send one now, edit it or remove it. */
export function MessageQueue({ items, waitsFor, onSendNow, onEdit, onRemove }: MessageQueueProps) {
  if (!items.length) return null;
  return (
    <section className={styles.queue} aria-label="Waiting messages">
      <h3 className={styles.title}>{TITLES[waitsFor]}</h3>
      <ul className={styles.list}>
        {items.map(({ id, text, files }) => {
          const name = text || photos(files.length);
          return (
            <li key={id} className={styles.row}>
              <span className={styles.text}>{name}</span>
              {text && files.length > 0 && (
                <span className={styles.photos}>{photos(files.length)}</span>
              )}
              <IconButton
                icon="arrow-up"
                size="sm"
                label={`Send now: ${name}`}
                title="Send now"
                onClick={() => onSendNow(id)}
              />
              <IconButton
                icon="edit"
                size="sm"
                label={`Edit: ${name}`}
                title="Edit"
                onClick={() => onEdit(id)}
              />
              <IconButton
                icon="close"
                size="sm"
                label={`Remove: ${name}`}
                title="Remove"
                onClick={() => onRemove(id)}
              />
            </li>
          );
        })}
      </ul>
    </section>
  );
}
