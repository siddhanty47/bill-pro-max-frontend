/**
 * @fileoverview Assistant layout mode
 * @description `useAssistantMode()` → `[mode, setMode]`: `'classic'` (sidebar, page, side
 * chat) or `'ai'` (history, center chat, the app in a panel). Saved per device in
 * localStorage `bpm.assistantMode`. Phones always get classic: three panels don't fit.
 */
import { useCallback, useState } from 'react';
import { PHONE_QUERY, useMediaQuery } from './useMediaQuery';

export type AssistantMode = 'classic' | 'ai';

const KEY = 'bpm.assistantMode';

function readMode(): AssistantMode {
  try {
    return localStorage.getItem(KEY) === 'ai' ? 'ai' : 'classic';
  } catch {
    return 'classic';
  }
}

export function useAssistantMode(): [AssistantMode, (mode: AssistantMode) => void] {
  const isPhone = useMediaQuery(PHONE_QUERY);
  const [mode, setModeState] = useState<AssistantMode>(readMode);
  const setMode = useCallback((next: AssistantMode) => {
    setModeState(next);
    try {
      localStorage.setItem(KEY, next);
    } catch {
      /* storage blocked: the mode still applies for this session */
    }
  }, []);
  return [isPhone ? 'classic' : mode, setMode];
}
