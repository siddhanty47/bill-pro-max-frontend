import { createContext, useContext } from 'react';
import type { Business } from '../../types';
import type { TalkState, TalkStep } from './talkState';

export interface Talk {
  /** Missing until the first step is saved */
  business?: Business;
  state: TalkState;
  set: (change: (state: TalkState) => TalkState) => void;
  go: (step: TalkStep) => void;
  /** To the app; the talk stays open and can be gone on with */
  leave: () => void;
}

export const TalkContext = createContext<Talk | null>(null);

export function useTalk(): Talk {
  const talk = useContext(TalkContext);
  if (!talk) throw new Error('useTalk outside the setup talk');
  return talk;
}

/** The steps after the first one: there is a business */
export function useBusinessTalk(): Talk & { businessId: string } {
  const talk = useTalk();
  return { ...talk, businessId: talk.business?._id ?? '' };
}
