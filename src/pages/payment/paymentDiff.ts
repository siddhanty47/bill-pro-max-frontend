/** What the payment edit form changed (PATCH /payments/:id). */
import type { Payment, UpdatePaymentInput } from '../../types';

export type PaymentEditValues = {
  amount: number;
  method: Payment['method'];
  reference: string;
  date: string;
  notes: string;
  /** '' = the default site */
  siteCode: string;
};

export const day = (d: string): string => new Date(d).toISOString().split('T')[0];

/** The PATCH body: only fields that differ from the payment; site only for on-account ones */
export function diffPayment(p: Payment, v: PaymentEditValues): UpdatePaymentInput {
  const out: UpdatePaymentInput = {};
  if (v.amount !== p.amount) out.amount = v.amount;
  if (v.method !== p.method) out.method = v.method;
  if (v.date !== day(p.date)) out.date = v.date;
  if (v.reference.trim() !== (p.reference ?? '')) out.reference = v.reference.trim();
  if (v.notes.trim() !== (p.notes ?? '')) out.notes = v.notes.trim();
  if (!p.billId && v.siteCode !== (p.siteCode ?? '')) out.siteCode = v.siteCode || null;
  return out;
}
