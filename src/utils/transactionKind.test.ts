import { describe, expect, it } from 'vitest';
import { KIND_LABEL, kindOfPayment } from './transactionKind';

describe('transaction kinds', () => {
  it('labels every kind as the spec names it', () => {
    expect(KIND_LABEL).toEqual({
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
    });
  });

  it('keeps a stored kind', () => {
    expect(kindOfPayment({ kind: 'expense', type: 'payable' })).toBe('expense');
  });

  it('reads a row saved before kinds existed', () => {
    expect(kindOfPayment({ type: 'receivable', depositId: 'd1' })).toBe('deposit_adjusted');
    expect(kindOfPayment({ type: 'receivable' })).toBe('receipt');
    expect(kindOfPayment({ type: 'payable', purchaseId: 'p1' })).toBe('supplier_payment');
    expect(kindOfPayment({ type: 'payable' })).toBe('payout');
  });
});
