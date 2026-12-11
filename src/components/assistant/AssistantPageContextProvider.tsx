import { useCallback, useState, type ReactNode } from 'react';
import { PartContext, SetterContext, type PageContextPart, type Setter } from './pageContext';

/** Holds the part registered by the page on screen. Mount once around the routes and the panel. */
export default function AssistantPageContextProvider({ children }: { children: ReactNode }) {
  const [entry, setEntry] = useState<{ owner: symbol; part: PageContextPart } | null>(null);
  const set = useCallback<Setter>((owner, part) => {
    setEntry(prev => (part ? { owner, part } : prev?.owner === owner ? null : prev));
  }, []);
  return (
    <SetterContext.Provider value={set}>
      <PartContext.Provider value={entry?.part ?? null}>{children}</PartContext.Provider>
    </SetterContext.Provider>
  );
}
