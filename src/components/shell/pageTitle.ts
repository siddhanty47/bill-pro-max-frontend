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

/** Where a page's `BackLink` says back goes when there is no previous screen. */
export type BackTarget = { to: string; label: string };

/**
 * Phone top bar back button. The bar shows it on every screen but Home; a page's `BackLink`
 * hands it the page's fallback instead of drawing its own link.
 */
export type PhoneBackState = { barMounted: boolean; target: BackTarget | null };
export type PhoneBackSetters = {
  setBarMounted: (mounted: boolean) => void;
  setTarget: (target: BackTarget | null) => void;
};
export const PhoneBackStateContext = createContext<PhoneBackState>({
  barMounted: false,
  target: null,
});
export const PhoneBackSettersContext = createContext<PhoneBackSetters | null>(null);

/** Whether the phone top bar is on screen (it draws the back button). */
export function usePhoneBarMounted(): boolean {
  return useContext(PhoneBackStateContext).barMounted;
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
