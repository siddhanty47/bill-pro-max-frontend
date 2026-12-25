/**
 * Holds where back goes on the current screen (`pageTitle.ts` `BackStateContext`): the page's
 * `BackLink` fallback and whether the phone top bar draws the button. Wraps both shells.
 */
import { useMemo, useState, type ReactNode } from 'react';
import { BackSettersContext, BackStateContext, type BackTarget } from './pageTitle';

export function BackProvider({ children }: { children: ReactNode }) {
  const [barMounted, setBarMounted] = useState(false);
  const [target, setTarget] = useState<BackTarget | null>(null);
  const setters = useMemo(() => ({ setBarMounted, setTarget }), []);
  const state = useMemo(() => ({ barMounted, target }), [barMounted, target]);
  return (
    <BackSettersContext.Provider value={setters}>
      <BackStateContext.Provider value={state}>{children}</BackStateContext.Provider>
    </BackSettersContext.Provider>
  );
}
