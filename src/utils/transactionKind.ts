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
