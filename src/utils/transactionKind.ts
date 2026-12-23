/**
 * Transaction kind labels and the kind of a row saved before kinds existed
 * (mirrors backend `kindOf` without party roles).
 */
import type { Payment, TransactionKind } from '../types';

export const KIND_LABEL: Record<TransactionKind, string> = {
  receipt: 'Receipt',
  deposit_received: 'Deposit received',
  deposit_refunded: 'Deposit refunded',
  deposit_adjusted: 'Deposit adjusted',
  supplier_payment: 'Supplier payment',
  payout: 'Client payout',
  expense: 'Expense',
  salary: 'Salary',
  other_income: 'Other income',
  owner_money: 'Owner money',
  transfer: 'Transfer',
};

/** A payment's kind: the stored one, else what an old row was */
export function kindOfPayment(
  p: Pick<Payment, 'type'> & Partial<Pick<Payment, 'kind' | 'depositId' | 'purchaseId'>>
): TransactionKind {
  if (p.kind) return p.kind;
  if (p.depositId) return 'deposit_adjusted';
  if (p.type === 'receivable') return 'receipt';
  if (p.purchaseId) return 'supplier_payment';
  return 'payout';
}

/** Kinds recorded with no party, from the entry form (mirrors backend ENTRY_KINDS) */
export const ENTRY_KINDS = ['expense', 'other_income', 'owner_money', 'transfer'] as const;
export type EntryKind = (typeof ENTRY_KINDS)[number];

/** True for an expense, other income, owner money or transfer */
export function isEntryKind(kind: string | undefined): kind is EntryKind {
  return !!kind && (ENTRY_KINDS as readonly string[]).includes(kind);
}
