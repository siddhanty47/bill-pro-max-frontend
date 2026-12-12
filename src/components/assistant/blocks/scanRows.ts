/**
 * @file Scan review rules shared by the review list and its edit dialog.
 */
import type { AssistantScanResult } from '../../../types';

/** One item line of the edit form. */
export interface Line {
  itemId: string;
  quantity: string;
  /** Text read off the photo, for a line not matched to an item. */
  read?: string;
}

/** Mirrors the backend's `createProblem`: a row can be created when nothing is missing. */
export function canCreate(scan: AssistantScanResult | null): boolean {
  if (!scan || scan.createdChallanId || scan.createJobId) return false;
  const d = scan.draft;
  return Boolean(
    d.partyId &&
    d.agreementId &&
    d.date &&
    d.items.length &&
    [...d.items, ...d.damagedItems].every(i => i.itemId)
  );
}

/** Why the form can't be saved yet, or null. */
export function rowFormProblem(v: {
  partyId: string;
  agreementId: string;
  date: string;
  lines: Line[];
}): string | null {
  if (!v.partyId) return 'Pick the party.';
  if (!v.agreementId) return 'Pick the site.';
  if (!v.date) return 'Pick the date.';
  if (!v.lines.length) return 'Add at least one item.';
  if (v.lines.some(l => !l.itemId)) return 'Pick an item on every line.';
  if (v.lines.some(l => !/^\d+$/.test(l.quantity) || Number(l.quantity) < 1)) {
    return 'Quantities must be whole numbers of 1 or more.';
  }
  return null;
}
