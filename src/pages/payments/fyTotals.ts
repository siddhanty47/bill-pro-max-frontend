import { fyOf } from '../../utils/financialYear';
import type { Payment, Trend } from '../../types';

export interface FyTotals {
  received: number;
  paidOut: number;
  net: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** A transfer moves money between accounts and owner money is the owner's: neither is income or spending */
const counts = (p: Payment) => p.kind !== 'transfer' && p.kind !== 'owner_money';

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
    if (p.status !== 'completed' || !counts(p) || fyOf(new Date(p.date)) !== fy) continue;
    if (p.type === 'receivable') received += p.amount;
    else if (p.type === 'payable') paidOut += p.amount;
  }
  return { received: round2(received), paidOut: round2(paidOut), net: round2(received - paidOut) };
}

/** Calendar month of an instant in India, as YYYY-MM */
const istMonth = (d: Date) => new Date(d.getTime() + 330 * 60 * 1000).toISOString().slice(0, 7);

export interface MonthTotals {
  received: Trend;
  paidOut: Trend;
}

/**
 * Completed payments received and paid out this IST month (`value`) and last (`previous`):
 * the same payments as `fyTotals`, so the month bar and the year figures follow one rule.
 */
export function monthTotals(payments: Payment[], now: Date = new Date()): MonthTotals {
  const thisMonth = istMonth(now);
  const wall = new Date(now.getTime() + 330 * 60 * 1000);
  const lastMonth = new Date(Date.UTC(wall.getUTCFullYear(), wall.getUTCMonth() - 1, 1))
    .toISOString()
    .slice(0, 7);
  const totals = {
    received: { value: 0, previous: 0 },
    paidOut: { value: 0, previous: 0 },
  };
  for (const p of payments) {
    if (p.status !== 'completed' || !counts(p)) continue;
    const month = istMonth(new Date(p.date));
    const key = month === thisMonth ? 'value' : month === lastMonth ? 'previous' : null;
    if (!key) continue;
    if (p.type === 'receivable') totals.received[key] += p.amount;
    else if (p.type === 'payable') totals.paidOut[key] += p.amount;
  }
  for (const t of [totals.received, totals.paidOut]) {
    t.value = round2(t.value);
    t.previous = round2(t.previous);
  }
  return totals;
}
