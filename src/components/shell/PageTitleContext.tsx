/**
 * Lets a page's `PageHeader` hand its title to the phone top bar. Without a provider
 * (desktop shell is also wrapped, but embedded frames and tests may not be) setting is a no-op.
 */
import { useState, type ReactNode } from 'react';
import {
  ActionsSlotContext,
  ActionsSlotSetterContext,
  BackSlotContext,
  BackSlotSetterContext,
  SetterContext,
  TitleContext,
} from './pageTitle';

export function PageTitleProvider({ children }: { children: ReactNode }) {
  const [title, setTitle] = useState<string | null>(null);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [backSlot, setBackSlot] = useState<HTMLElement | null>(null);
  return (
    <SetterContext.Provider value={setTitle}>
      <BackSlotSetterContext.Provider value={setBackSlot}>
        <BackSlotContext.Provider value={backSlot}>
          <ActionsSlotSetterContext.Provider value={setSlot}>
            <ActionsSlotContext.Provider value={slot}>
              <TitleContext.Provider value={title}>{children}</TitleContext.Provider>
            </ActionsSlotContext.Provider>
          </ActionsSlotSetterContext.Provider>
        </BackSlotContext.Provider>
      </BackSlotSetterContext.Provider>
    </SetterContext.Provider>
  );
}
