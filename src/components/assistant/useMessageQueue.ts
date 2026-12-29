/**
 * @file useMessageQueue
 * @description Messages sent while the assistant is working. They wait in order and go one at a
 * time; `paused` holds them after Stop or an error, until a turn goes through again.
 */
import { useCallback, useMemo, useRef, useState } from 'react';
import type { AssistantPageContext } from '../../types';

export interface QueuedMessage {
  id: number;
  text: string;
  files: File[];
  /** Object URLs of `files`; whoever takes the message owns them. */
  previews: string[];
  /** The page the user was on when they sent it. */
  pageContext?: AssistantPageContext;
}

export function useMessageQueue() {
  const [items, setItems] = useState<QueuedMessage[]>([]);
  const [paused, setPaused] = useState(false);
  const list = useRef<QueuedMessage[]>([]);
  const nextId = useRef(1);

  const put = useCallback((next: QueuedMessage[]) => {
    list.current = next;
    setItems(next);
  }, []);

  const add = useCallback(
    (message: Omit<QueuedMessage, 'id'>) =>
      put([...list.current, { ...message, id: nextId.current++ }]),
    [put]
  );

  /** Takes a message out (the first when no id is given). */
  const take = useCallback(
    (id?: number): QueuedMessage | undefined => {
      const found =
        id === undefined ? list.current[0] : list.current.find(message => message.id === id);
      if (found) put(list.current.filter(message => message !== found));
      return found;
    },
    [put]
  );

  const moveFirst = useCallback(
    (id: number) => {
      const found = list.current.find(message => message.id === id);
      if (found) put([found, ...list.current.filter(message => message !== found)]);
    },
    [put]
  );

  /** Empties the queue and hands back what was in it. */
  const clear = useCallback(() => {
    const all = list.current;
    put([]);
    setPaused(false);
    return all;
  }, [put]);

  return useMemo(
    () => ({ items, paused, setPaused, add, take, moveFirst, clear }),
    [items, paused, add, take, moveFirst, clear]
  );
}
