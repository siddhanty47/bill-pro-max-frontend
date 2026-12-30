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
 * Back on every screen but Home (provider: `BackProvider`, around both shells). A page's
 * `BackLink` registers its fallback as `target`; without one, `PageHeader` draws a default
 * back link on desktop. On phones the top bar draws the button (`barMounted`) instead.
 */
export type BackState = { barMounted: boolean; target: BackTarget | null };
export type BackSetters = {
  setBarMounted: (mounted: boolean) => void;
  setTarget: (target: BackTarget | null) => void;
};
export const BackStateContext = createContext<BackState>({ barMounted: false, target: null });
export const BackSettersContext = createContext<BackSetters | null>(null);

/** Whether the phone top bar is on screen (it draws the back button). */
export function usePhoneBarMounted(): boolean {
  return useContext(BackStateContext).barMounted;
}

export function usePageActionsSlot(): HTMLElement | null {
  return useContext(ActionsSlotContext);
}

/** The current page's title, or null when no page has published one. */
export function usePageTitle(): string | null {
  return useContext(TitleContext);
}

/** Publishes `title` while mounted and `active`. Returns whether a shell is there to show it. */
export function useSetPageTitle(title: string, active = true): boolean {
  const set = useContext(SetterContext);
  useEffect(() => {
    if (!set || !active) return;
    set(title);
    return () => set(null);
  }, [set, title, active]);
  return !!set;
}

/** Whether the page is inside the phone shell (top bar, bottom bar, `?panel=` sheets). */
export function useInPhoneShell(): boolean {
  return !!useContext(SetterContext);
}
