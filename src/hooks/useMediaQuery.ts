/**
 * @fileoverview Media query hook
 * @description `useMediaQuery(query)` is true while the CSS media query matches and
 * re-renders when it changes. `PHONE_QUERY` is the app's phone breakpoint (the same
 * 768px as the `@media` blocks in the CSS modules), and it stays true on a phone held sideways so
 * turning the phone never swaps the layout and closes an open form (`RotateCover` hides the app then).
 */
import { useCallback, useSyncExternalStore } from 'react';

/**
 * A phone held sideways. The 500px minimum keeps out an upright phone with its keyboard open (wider
 * than tall), the 959px maximum tablets.
 */
export const SIDEWAYS_PHONE_QUERY =
  '(orientation: landscape) and (pointer: coarse) and (max-height: 500px) and (min-width: 500px) and (max-width: 959px)';

export const PHONE_QUERY = `(max-width: 768px), ${SIDEWAYS_PHONE_QUERY}`;

function media(query: string): MediaQueryList | null {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia(query)
    : null;
}

export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const mql = media(query);
      mql?.addEventListener('change', onChange);
      return () => mql?.removeEventListener('change', onChange);
    },
    [query]
  );
  return useSyncExternalStore(
    subscribe,
    () => media(query)?.matches ?? false,
    () => false
  );
}
