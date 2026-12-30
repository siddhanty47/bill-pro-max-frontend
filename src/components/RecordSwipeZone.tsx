/**
 * The part of a detail page where a sideways slide moves to the next or previous record: the top
 * of the page and the "2 of 100" row. The tabs below keep their own slide.
 */
import { useContext, type ReactNode } from 'react';
import { DeckContext, useCardActive } from './recordCard';
import { useSwipe } from './ui';

/** A little further than a tab slide: changing the record is the bigger step. */
const THRESHOLD_PX = 80;

export function RecordSwipeZone({ children }: { children: ReactNode }) {
  const swipe = useContext(DeckContext)?.swipe;
  const active = useCardActive();
  const { ref } = useSwipe({ ...swipe, threshold: THRESHOLD_PX });
  return <div ref={swipe && active ? ref : undefined}>{children}</div>;
}
