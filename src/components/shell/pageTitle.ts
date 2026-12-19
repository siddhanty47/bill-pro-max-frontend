/** Page title handed from `PageHeader` to the phone top bar (provider: `PageTitleContext.tsx`). */
import { createContext, useContext, useEffect } from 'react';

export type PageTitleSetter = (title: string | null) => void;

export const TitleContext = createContext<string | null>(null);
export const SetterContext = createContext<PageTitleSetter | null>(null);

/** The current page's title, or null when no page has published one. */
export function usePageTitle(): string | null {
  return useContext(TitleContext);
}

/** Publishes `title` while mounted. Returns whether a shell is there to show it. */
export function useSetPageTitle(title: string): boolean {
  const set = useContext(SetterContext);
  useEffect(() => {
    if (!set) return;
    set(title);
    return () => set(null);
  }, [set, title]);
  return !!set;
}
