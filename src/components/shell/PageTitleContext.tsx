/**
 * Lets a page's `PageHeader` hand its title to the phone top bar. Without a provider
 * (desktop shell is also wrapped, but embedded frames and tests may not be) setting is a no-op.
 */
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

type Setter = (title: string | null) => void;

const TitleContext = createContext<string | null>(null);
const SetterContext = createContext<Setter | null>(null);

export function PageTitleProvider({ children }: { children: ReactNode }) {
  const [title, setTitle] = useState<string | null>(null);
  return (
    <SetterContext.Provider value={setTitle}>
      <TitleContext.Provider value={title}>{children}</TitleContext.Provider>
    </SetterContext.Provider>
  );
}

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
