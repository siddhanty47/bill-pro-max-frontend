import type { Bill } from '../types';

type BillStatus = Bill['status'];

/** Issued = anything but a draft or a cancelled bill. Issued bills are never edited or deleted. */
export function isIssued(bill: Pick<Bill, 'status'>): boolean {
  return bill.status !== 'draft' && bill.status !== 'cancelled';
}

/**
 * Mirrors the backend `assertStatusTransition`: only draft -> sent | cancelled. An issued bill's
 * paid / part paid / overdue status follows the payments applied to it, never a hand change.
 */
export function canChangeStatus(from: BillStatus, to: BillStatus): boolean {
  if (from === to) return false;
  return from === 'draft' && (to === 'sent' || to === 'cancelled');
}
