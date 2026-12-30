/**
 * What a detail page knows about the card it is drawn in (`RecordDeck`). On phones the next or
 * previous record is a real page waiting behind the open one, so a page reads its id from its
 * card, and only the card on top (`active`) may touch things shared by the whole screen: the
 * page title, back target, bottom action bar, assistant context and tab ids.
 */
import { createContext, useContext } from 'react';
import { useParams } from 'react-router-dom';

export interface RecordCard {
  param: string;
  id: string;
  /** On top: the open record. False for the one behind and the one sliding away. */
  active: boolean;
}

export const RecordCardContext = createContext<RecordCard | null>(null);

/** The record id for a detail page: its card's, or the route param outside a deck. */
export function useRecordParam(param: string): string | undefined {
  const card = useContext(RecordCardContext);
  const params = useParams();
  return card?.param === param ? card.id : params[param];
}

/** False only for a page drawn behind the open record or sliding away. */
export function useCardActive(): boolean {
  return useContext(RecordCardContext)?.active ?? true;
}

export interface SwipeSteps {
  onPrev: () => void;
  onNext: () => void;
  onDrag: (dx: number) => void;
}

export interface Deck {
  /** Set while records can be slid (a phone, opened from a list) */
  swipe: SwipeSteps | null;
  /** The deck draws the "2 of 100" row itself (phones) */
  ownsPager: boolean;
}

export const DeckContext = createContext<Deck | null>(null);

/**
 * Where `PhoneActionBar` draws itself inside a deck: outside the cards, because a moving card
 * would drag a fixed bar along. Undefined outside a deck, null until the element exists.
 */
export const ActionBarSlotContext = createContext<HTMLElement | null | undefined>(undefined);
