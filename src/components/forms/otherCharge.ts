/**
 * @file Other charge on a challan
 * @description One extra charge with a note (labour, cleaning…), billed with cartage. A note is
 * required when the amount is above zero; the backend applies the same rule.
 */

import { z } from 'zod';

export const OTHER_CHARGE_NOTE_REQUIRED = 'Add a note for the other charge';

export function otherChargeRefine(
  v: { otherCharge?: number; otherChargeNote?: string },
  ctx: z.RefinementCtx
): void {
  if ((v.otherCharge ?? 0) > 0 && !v.otherChargeNote?.trim()) {
    ctx.addIssue({
      code: 'custom',
      path: ['otherChargeNote'],
      message: OTHER_CHARGE_NOTE_REQUIRED,
    });
  }
}

/** What to send: the amount as typed, the note only with an amount above zero */
export function otherChargeOut(v: { otherCharge?: number; otherChargeNote?: string }): {
  otherCharge?: number;
  otherChargeNote?: string;
} {
  const note = v.otherChargeNote?.trim();
  return {
    otherCharge: v.otherCharge,
    otherChargeNote: (v.otherCharge ?? 0) > 0 && note ? note : undefined,
  };
}
