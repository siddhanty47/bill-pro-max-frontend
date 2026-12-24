/**
 * @file In-app history, the way native apps treat back: React Router keeps the position of each
 * entry in `history.state.idx` (0 = the first screen of this tab). Every entry's path, and the
 * page title shown at each path, is remembered for the tab (sessionStorage), so a back control
 * knows whether there is a screen to return to and can name it, the way iOS does.
 */
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

export type NavEntry = { path: string; title?: string };

const KEY = 'bpm.nav.entries';
const TITLES_KEY = 'bpm.nav.titles';
/** Titles kept for this many paths at most */
const MAX_TITLES = 200;
let entries: Record<number, { path: string }> = load(KEY);
let titles: Record<string, string> = load(TITLES_KEY);
let version = 0;
const listeners = new Set<() => void>();

function load<T extends object>(key: string): T {
  try {
    return JSON.parse(sessionStorage.getItem(key) ?? '{}') as T;
  } catch {
    return {} as T;
  }
}

function save() {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(entries));
    sessionStorage.setItem(TITLES_KEY, JSON.stringify(titles));
  } catch {
    /* storage blocked: titles last until reload */
  }
  version += 1;
  listeners.forEach(l => l());
}

/** Position of the current entry in this tab's history; 0 when unknown */
export function historyIndex(): number {
  const idx = (window.history.state as { idx?: unknown } | null)?.idx;
  return typeof idx === 'number' ? idx : 0;
}

export function entryAt(idx: number): NavEntry | undefined {
  const e = entries[idx];
  if (!e) return undefined;
  const title = titles[e.path];
  return title ? { path: e.path, title } : { path: e.path };
}

/** Records the path of the entry at `idx`; a new path there forgets the entries after it. */
export function recordPath(idx: number, path: string) {
  if (entries[idx]?.path === path) return;
  entries = { ...entries, [idx]: { path } };
  // Entries after a new push are gone from history: forget them
  for (const k of Object.keys(entries)) if (Number(k) > idx) delete entries[Number(k)];
  save();
}

/** Records the page title shown at `path` (titles are kept per path, newest last). */
export function recordTitle(path: string, title: string) {
  if (titles[path] === title) return;
  const next = { ...titles };
  delete next[path];
  next[path] = title;
  const keys = Object.keys(next);
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX_TITLES))) delete next[k];
  titles = next;
  save();
}

/** Test helper: forget everything */
export function resetNavHistory() {
  entries = {};
  titles = {};
  save();
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

const pathOf = (l: { pathname: string; search: string }) => l.pathname + l.search;

/** Mount once inside the router: records the path of every entry the user visits. */
export function useRecordNavHistory() {
  const location = useLocation();
  useEffect(() => {
    recordPath(historyIndex(), pathOf(location));
  }, [location]);
}

/**
 * Publishes the page title for the current entry (PageHeader calls this). Reads the URL from
 * `window.location`, so it works outside a router too (kit tests).
 */
export function useRecordPageTitle(title: string | undefined) {
  useEffect(() => {
    if (title) recordTitle(pathOf(window.location), title);
  }, [title]);
}

/**
 * Back like a native app: to the previous screen when this tab has one, else up to `fallback`
 * (a deep link, a refresh, a shared URL), replacing the entry so back does not loop.
 * `previous` is the screen back returns to, when known.
 */
export function useBack(fallback: string) {
  const navigate = useNavigate();
  // Re-render when titles arrive or the location changes
  useSyncExternalStore(subscribe, () => version);
  useLocation();
  const idx = historyIndex();
  const canGoBack = idx > 0;
  const previous = canGoBack ? entryAt(idx - 1) : undefined;
  const back = useCallback(() => {
    if (historyIndex() > 0) navigate(-1);
    else navigate(fallback, { replace: true });
  }, [navigate, fallback]);
  return { back, canGoBack, previous };
}
