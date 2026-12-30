/**
 * @file usePhoneChatScroll
 * @description How the phone chat scrolls. A sent question moves to the top and its answer fills
 * in below it; later output (a card button, a confirm) is followed only when the user is already at
 * the end; the keyboard opening or the screen being reopened never loses the place.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ChatPart } from './useAssistantTurn';

/** Closer to the end than this counts as being at the end. */
const NEAR_END_PX = 80;
/** Space kept above a question moved to the top: the list's own padding, header included. */
const topGap = (list: HTMLElement): number => parseFloat(getComputedStyle(list).paddingTop) || 16;

const smooth = (): ScrollBehavior =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ? 'auto' : 'smooth';

export interface PhoneChatScrollArgs {
  /** False for the desktop views, which scroll their own way. */
  enabled: boolean;
  /** Whether the chat is on screen (the phone keeps it mounted while closed). */
  visible: boolean;
  parts: ChatPart[];
  busy: boolean;
  error: string | null;
}

export function usePhoneChatScroll({ enabled, visible, parts, busy, error }: PhoneChatScrollArgs) {
  const listRef = useRef<HTMLDivElement>(null);
  const lastTurnRef = useRef<HTMLDivElement>(null);
  const atEndRef = useRef(true);
  const topRef = useRef(0);
  const heightRef = useRef(0);
  const [atEnd, setAtEnd] = useState(true);

  // The question sent from this screen that holds the top of the list.
  const last = parts[parts.length - 1];
  const [anchor, setAnchor] = useState<ChatPart | null>(null);
  if (enabled && busy && last?.kind === 'user' && last !== anchor) setAnchor(last);

  const measure = useCallback(() => {
    const list = listRef.current;
    if (!list || list.clientHeight === 0) return; // hidden: keep the last known place
    topRef.current = list.scrollTop;
    atEndRef.current = list.scrollHeight - list.scrollTop - list.clientHeight <= NEAR_END_PX;
    setAtEnd(atEndRef.current);
  }, []);

  const scrollToEnd = useCallback((behavior: ScrollBehavior = smooth()) => {
    const list = listRef.current;
    list?.scrollTo({ top: list.scrollHeight, behavior });
  }, []);

  const seen = useRef({ parts, busy, error, anchor });
  useLayoutEffect(() => {
    const before = seen.current;
    seen.current = { parts, busy, error, anchor };
    if (!enabled) return;
    if (anchor && anchor !== before.anchor) {
      const list = listRef.current;
      list?.scrollTo({
        top: (lastTurnRef.current?.offsetTop ?? 0) - topGap(list),
        behavior: smooth(),
      });
      return;
    }
    if (parts[0] !== before.parts[0]) {
      scrollToEnd('auto'); // another chat was opened
      return;
    }
    const changed =
      parts !== before.parts || (busy && !before.busy) || (!!error && error !== before.error);
    if (!changed) return;
    const answersQuestion = before.parts[before.parts.length - 1]?.kind === 'user';
    if (atEndRef.current && !answersQuestion) scrollToEnd();
    else measure();
  }, [enabled, parts, busy, error, anchor, scrollToEnd, measure]);

  // A hidden list loses its scroll position: put it back when the screen opens again.
  useLayoutEffect(() => {
    if (!enabled || !visible || !listRef.current) return;
    listRef.current.scrollTop = topRef.current;
    measure();
  }, [enabled, visible, measure]);

  // The keyboard (or a growing message box) resizes the list.
  useEffect(() => {
    const list = listRef.current;
    if (!enabled || !list || typeof ResizeObserver === 'undefined') return;
    heightRef.current = list.clientHeight;
    const observer = new ResizeObserver(() => {
      const before = heightRef.current;
      const now = list.clientHeight;
      heightRef.current = now;
      if (!before || !now || before === now) return;
      const field = document.activeElement;
      if (field && field !== list && list.contains(field)) {
        field.scrollIntoView({ block: 'nearest' }); // typing in a draft form
      } else if (atEndRef.current) {
        list.scrollTop = list.scrollHeight;
      }
      measure();
    });
    observer.observe(list);
    return () => observer.disconnect();
  }, [enabled, measure]);

  return {
    listRef,
    lastTurnRef,
    /** The last turn fills the list, so its question can reach the top. */
    anchored: anchor !== null && parts.includes(anchor),
    atEnd,
    onScroll: measure,
    scrollToEnd,
  };
}
