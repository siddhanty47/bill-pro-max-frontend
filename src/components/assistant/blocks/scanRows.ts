/**
 * @file Scan review rules shared by the review list and its edit dialog.
 */
import type { AssistantJob, AssistantJobItem, AssistantScanResult } from '../../../types';

/** Rows of a group shown before "Show all" */
export const FIRST_ROWS = 5;

/** The scan of a photo that could be read. */
export const scanOf = (item: AssistantJobItem): AssistantScanResult | null =>
  item.status === 'done' && item.result ? (item.result as unknown as AssistantScanResult) : null;

/** The challan a row became: on the row itself, or in the create run until the scan is read again. */
export function createdOf(
  item: AssistantJobItem,
  create: AssistantJob | undefined
): { id: string; number: string } | null {
  const scan = scanOf(item);
  if (scan?.createdChallanId) {
    return { id: scan.createdChallanId, number: scan.createdChallanNumber ?? '' };
  }
  const made = create?.items.find(i => i.key === item.key && i.status === 'done')?.result;
  return made ? { id: String(made.challanId), number: String(made.challanNumber) } : null;
}

/** One item line of the edit form. */
export interface Line {
  itemId: string;
  quantity: string;
  /** Text read off the photo, for a line not matched to an item. */
  read?: string;
}

/** Mirrors the backend's `createProblem`: a row can be created when nothing is missing. */
export function canCreate(scan: AssistantScanResult | null): boolean {
  if (!scan || scan.createdChallanId || scan.createJobId || scan.removed) return false;
  const d = scan.draft;
  return Boolean(
    d.partyId &&
    d.agreementId &&
    d.date &&
    d.items.length &&
    [...d.items, ...d.damagedItems].every(i => i.itemId)
  );
}

/** A row a person still has to look at: not ready, not created or being created, not removed. */
export function needsFix(scan: AssistantScanResult | null): scan is AssistantScanResult {
  return Boolean(
    scan && !scan.ready && !scan.createdChallanId && !scan.createJobId && !scan.removed
  );
}

/** What to check on a row, in words: where it disagrees, what is missing, what was hard to read. */
export function fixReasons(scan: AssistantScanResult): string[] {
  const d = scan.draft;
  const reasons = [...scan.conflicts];
  if (!d.partyId) {
    reasons.push(
      d.partyName ? `Pick the party: the photo says ${d.partyName}.` : 'Pick the party.'
    );
  } else if (!d.agreementId && !reasons.some(r => r.startsWith('Pick the site'))) {
    reasons.push('Pick the site.');
  }
  if (!d.date && !reasons.some(r => /\bdate(d)?\b/.test(r))) reasons.push('Pick the date.');
  if (!d.items.length) reasons.push('Add the items.');
  if ([...d.items, ...d.damagedItems].some(i => !i.itemId)) reasons.push('Match every item.');
  // Once a person has saved the row, what the scan was unsure of is settled
  if (!scan.edited) {
    reasons.push(...d.warnings);
    if (d.confidence !== 'high' && !reasons.length) {
      reasons.push('The photo was hard to read. Check it against the form.');
    }
  }
  return reasons;
}

const LINE_QTY = /^\d+$/;
const AMOUNT = /^\d+(\.\d{1,2})?$/;

/** Why the form can't be saved yet, or null. */
export function rowFormProblem(v: {
  partyId: string;
  agreementId: string;
  date: string;
  lines: Line[];
  damaged?: Line[];
  cartage?: string;
}): string | null {
  if (!v.partyId) return 'Pick the party.';
  if (!v.agreementId) return 'Pick the site.';
  if (!v.date) return 'Pick the date.';
  if (!v.lines.length) return 'Add at least one item.';
  const all = [...v.lines, ...(v.damaged ?? [])];
  if (all.some(l => !l.itemId)) return 'Pick an item on every line.';
  if (all.some(l => !LINE_QTY.test(l.quantity) || Number(l.quantity) < 1)) {
    return 'Quantities must be whole numbers of 1 or more.';
  }
  if (v.cartage?.trim() && !AMOUNT.test(v.cartage.trim())) return 'Enter the cartage as an amount.';
  return null;
}
