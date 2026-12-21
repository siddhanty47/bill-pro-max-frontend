import { fyOf } from '../../utils/financialYear';
import type { Payment } from '../../types';

export interface FyTotals {
  received: number;
  paidOut: number;
  net: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Completed payments received and paid out in the financial year (1 April – 31 March, IST days)
 * that contains `now`, and the net of the two. Pending, failed and cancelled payments are left
 * out, as on the dashboard.
 */
export function fyTotals(payments: Payment[], now: Date = new Date()): FyTotals {
  const fy = fyOf(now);
  let received = 0;
  let paidOut = 0;
  for (const p of payments) {
    if (p.status !== 'completed' || fyOf(new Date(p.date)) !== fy) continue;
    if (p.type === 'receivable') received += p.amount;
    else if (p.type === 'payable') paidOut += p.amount;
  }
  return { received: round2(received), paidOut: round2(paidOut), net: round2(received - paidOut) };
}
