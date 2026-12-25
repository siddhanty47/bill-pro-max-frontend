/**
 * Lets a page's `PageHeader` hand its title to the phone top bar. Without a provider
 * (desktop shell is also wrapped, but embedded frames and tests may not be) setting is a no-op.
 */
import { useMemo, useState, type ReactNode } from 'react';
import {
  ActionsSlotContext,
  ActionsSlotSetterContext,
  PhoneBackSettersContext,
  PhoneBackStateContext,
  type BackTarget,
  SetterContext,
  TitleContext,
} from './pageTitle';

export function PageTitleProvider({ children }: { children: ReactNode }) {
  const [title, setTitle] = useState<string | null>(null);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [barMounted, setBarMounted] = useState(false);
  const [target, setTarget] = useState<BackTarget | null>(null);
  const backSetters = useMemo(() => ({ setBarMounted, setTarget }), []);
  const backState = useMemo(() => ({ barMounted, target }), [barMounted, target]);
  return (
    <SetterContext.Provider value={setTitle}>
      <PhoneBackSettersContext.Provider value={backSetters}>
        <PhoneBackStateContext.Provider value={backState}>
          <ActionsSlotSetterContext.Provider value={setSlot}>
            <ActionsSlotContext.Provider value={slot}>
              <TitleContext.Provider value={title}>{children}</TitleContext.Provider>
            </ActionsSlotContext.Provider>
          </ActionsSlotSetterContext.Provider>
        </PhoneBackStateContext.Provider>
      </PhoneBackSettersContext.Provider>
    </SetterContext.Provider>
  );
}
