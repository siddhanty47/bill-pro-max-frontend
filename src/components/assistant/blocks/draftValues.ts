/** Value helpers shared by the draft forms. */

export const draftText = (v: unknown): string => (typeof v === 'string' ? v : '');

/** Put `value` on `out` when non-empty, else drop the key. */
export function setOptional(out: Record<string, unknown>, key: string, value: string): void {
  const v = value.trim();
  if (v) out[key] = v;
  else delete out[key];
}
