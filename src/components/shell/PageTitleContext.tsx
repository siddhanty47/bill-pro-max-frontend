/**
 * Lets a page's `PageHeader` hand its title to the phone top bar. Without a provider
 * (desktop shell is also wrapped, but embedded frames and tests may not be) setting is a no-op.
 */
import { useState, type ReactNode } from 'react';
import { SetterContext, TitleContext } from './pageTitle';

export function PageTitleProvider({ children }: { children: ReactNode }) {
  const [title, setTitle] = useState<string | null>(null);
  return (
    <SetterContext.Provider value={setTitle}>
      <TitleContext.Provider value={title}>{children}</TitleContext.Provider>
    </SetterContext.Provider>
  );
}
