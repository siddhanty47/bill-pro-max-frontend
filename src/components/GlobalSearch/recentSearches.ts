/** Recent global searches on this device (phone search page): newest first, at most 8. */
const KEY = 'bpm.recentSearches';
const MAX = 8;

export function getRecentSearches(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((q): q is string => typeof q === 'string') : [];
  } catch {
    return [];
  }
}

export function addRecentSearch(query: string): void {
  const q = query.trim();
  if (!q) return;
  const rest = getRecentSearches().filter(r => r.toLowerCase() !== q.toLowerCase());
  save([q, ...rest].slice(0, MAX));
}

export function clearRecentSearches(): void {
  save([]);
}

/** Writes can throw (Safari private mode, full storage); remembering searches is best-effort. */
function save(list: string[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* storage unavailable */
  }
}
