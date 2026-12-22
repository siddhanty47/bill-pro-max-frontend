/**
 * Shared names for a payment's split rows (opening balance or bill).
 */
import { DEFAULT_SITE_LABEL } from '../../utils/sites';

/** Key of the due a row points at: matches the backend `dueKey` */
export function dueKey(row: { billId?: string; openingSite?: string | null }): string {
  return row.billId ? `bill:${row.billId}` : `opening:${row.openingSite ?? '@default'}`;
}

/** The text a row is known by: the bill number, or "Old balance" (with its site when it has one) */
export function dueName(row: {
  kind: 'bill' | 'opening';
  billNumber?: string;
  siteCode?: string | null;
}): string {
  if (row.kind === 'bill') return row.billNumber ?? 'Bill';
  return row.siteCode ? `Old balance, ${row.siteCode}` : 'Old balance';
}

/** A site code for display (null = the party's own address) */
export function siteName(siteCode: string | null | undefined): string {
  return siteCode ?? DEFAULT_SITE_LABEL;
}

/** Due key → the amount typed for it (kept as typed) */
export type SplitDraft = Record<string, string>;

/** Σ of the typed amounts (blank and invalid boxes count as 0) */
export function splitTotal(value: SplitDraft): number {
  return Object.values(value).reduce((sum, v) => {
    const n = Number(v);
    return sum + (Number.isFinite(n) && n > 0 ? n : 0);
  }, 0);
}

export const SPLIT_TOO_BIG = 'The split adds up to more than the payment';
