/**
 * @file embed
 * @description Whether this window is the app embedded in AI mode's right panel. Read once
 * from the first URL (`?embed=1`), so navigation inside the frame needn't carry the flag.
 */

/** True when a URL search string carries `embed`. */
export function embeddedFrom(search: string): boolean {
  return new URLSearchParams(search).has('embed');
}

const IS_EMBEDDED = typeof window !== 'undefined' && embeddedFrom(window.location.search);

export function isEmbedded(): boolean {
  return IS_EMBEDDED;
}
