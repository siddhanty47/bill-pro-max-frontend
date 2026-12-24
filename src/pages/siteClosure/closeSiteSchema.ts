/**
 * Close site form: values and the schema built from the preview (pieces at the site and money
 * held set the limits). Backend: closeSiteSchema in types/api.ts.
 */
import { z } from 'zod';
import { formatMoney } from '../../utils/format';
import type { ClosurePreview, CloseSiteInput, DepositPurpose, Payment } from '../../types';

export interface CloseSiteValues {
  items: Array<{ returned: number }>;
  money: Array<{ adjust: number; rest: 'refund' | 'keep' }>;
  refundDate: string;
  refundMethod: Payment['method'];
  refundReference: string;
  reason: string;
}

const blankIsZero = (v: unknown) => (typeof v === 'number' && Number.isNaN(v) ? 0 : v);

export function closeSiteSchema(preview: ClosurePreview) {
  return z.object({
    items: z
      .array(z.object({ returned: z.number({ error: 'Enter a number' }) }))
      .superRefine((rows, ctx) =>
        rows.forEach((row, i) => {
          const atSite = preview.items[i]?.atSite ?? 0;
          if (atSite <= 0) return;
          if (!Number.isInteger(row.returned) || row.returned < 0 || row.returned > atSite) {
            ctx.addIssue({
              code: 'custom',
              path: [i, 'returned'],
              message: `0 to ${atSite}`,
            });
          }
        })
      ),
    money: z
      .array(
        z.object({
          adjust: z.preprocess(blankIsZero, z.number().min(0, 'Not below 0')),
          rest: z.enum(['refund', 'keep']),
        })
      )
      .superRefine((rows, ctx) => {
        // Both purposes pay the same bills: together they set at most what the bills owe
        let owed = preview.money[0]?.billsOwe ?? 0;
        rows.forEach((row, i) => {
          const m = preview.money[i];
          const cap = m ? Math.max(0, Math.min(m.held, owed)) : 0;
          if (row.adjust > cap) {
            ctx.addIssue({
              code: 'custom',
              path: [i, 'adjust'],
              message: `Up to ${formatMoney(cap)}`,
            });
          }
          owed -= Math.min(row.adjust, cap);
        });
      }),
    refundDate: z.string(),
    refundMethod: z.enum(['cash', 'bank_transfer', 'upi', 'cheque', 'other']),
    refundReference: z.string().max(100),
    reason: z.string().trim().min(1, 'Reason is required').max(500, 'Up to 500 characters'),
  });
}

/** Pieces that come back and pieces written off for an item row */
export function piecesOf(atSite: number, returned: number): { returned: number; lost: number } {
  if (atSite <= 0) return { returned: 0, lost: 0 };
  const r = Number.isFinite(returned) ? Math.min(Math.max(0, Math.trunc(returned)), atSite) : 0;
  return { returned: r, lost: atSite - r };
}

export const PURPOSE_LABEL: Record<DepositPurpose, string> = {
  security: 'Security deposit',
  advance: 'Advance',
};

/** The request body from the form */
export function toInput(
  preview: ClosurePreview,
  values: CloseSiteValues,
  accountId: string | undefined
): CloseSiteInput {
  return {
    agreementId: preview.agreementId,
    closeDate: preview.closeDate,
    reason: values.reason.trim(),
    items: preview.items.flatMap((item, i) =>
      item.atSite > 0
        ? [{ itemId: item.itemId, ...piecesOf(item.atSite, values.items[i]?.returned ?? 0) }]
        : []
    ),
    money: preview.money.map((m, i) => {
      const row = values.money[i];
      const adjust = Number.isFinite(row?.adjust) ? row.adjust : 0;
      return {
        purpose: m.purpose,
        adjust,
        rest: row?.rest ?? 'keep',
        ...(row?.rest === 'refund' && {
          refund: {
            date: values.refundDate,
            method: values.refundMethod,
            ...(accountId && { accountId }),
            ...(values.refundReference.trim() && { reference: values.refundReference.trim() }),
          },
        }),
      };
    }),
  };
}
