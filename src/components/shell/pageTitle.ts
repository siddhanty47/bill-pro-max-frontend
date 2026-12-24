/** Page title handed from `PageHeader` to the phone top bar (provider: `PageTitleContext.tsx`). */
import { createContext, useContext, useEffect } from 'react';

export type PageTitleSetter = (title: string | null) => void;

export const TitleContext = createContext<string | null>(null);
export const SetterContext = createContext<PageTitleSetter | null>(null);
/** Element in the phone top bar that `PageHeader` portals its page actions (⋯) into. */
export const ActionsSlotContext = createContext<HTMLElement | null>(null);
export const ActionsSlotSetterContext = createContext<((el: HTMLElement | null) => void) | null>(
  null
);

/** Element in the phone top bar, left of the title, that `BackLink` portals its back button into. */
export const BackSlotContext = createContext<HTMLElement | null>(null);
export const BackSlotSetterContext = createContext<((el: HTMLElement | null) => void) | null>(null);

export function usePageBackSlot(): HTMLElement | null {
  return useContext(BackSlotContext);
}

export function usePageActionsSlot(): HTMLElement | null {
  return useContext(ActionsSlotContext);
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

/** Whether the page is inside the phone shell (top bar, bottom bar, `?panel=` sheets). */
export function useInPhoneShell(): boolean {
  return !!useContext(SetterContext);
}
