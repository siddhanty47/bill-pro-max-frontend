/**
 * @fileoverview Media query hook
 * @description `useMediaQuery(query)` is true while the CSS media query matches and
 * re-renders when it changes. `PHONE_QUERY` is the app's phone breakpoint (the same
 * 768px as the `@media` blocks in the CSS modules).
 */
import { useCallback, useSyncExternalStore } from 'react';

export const PHONE_QUERY = '(max-width: 768px)';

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
