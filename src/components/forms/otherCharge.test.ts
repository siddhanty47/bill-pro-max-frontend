import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { OTHER_CHARGE_NOTE_REQUIRED, otherChargeOut, otherChargeRefine } from './otherCharge';

const schema = z
  .object({ otherCharge: z.number().optional(), otherChargeNote: z.string().optional() })
  .superRefine(otherChargeRefine);

describe('otherCharge', () => {
  it('needs a note only when the amount is above zero', () => {
    expect(
      schema.safeParse({ otherCharge: 5, otherChargeNote: ' ' }).error?.issues[0].message
    ).toBe(OTHER_CHARGE_NOTE_REQUIRED);
    expect(schema.safeParse({ otherCharge: 0 }).success).toBe(true);
    expect(schema.safeParse({}).success).toBe(true);
  });

  it('drops the note without an amount and trims it', () => {
    expect(otherChargeOut({ otherChargeNote: 'x' })).toEqual({
      otherCharge: undefined,
      otherChargeNote: undefined,
    });
    expect(otherChargeOut({ otherCharge: 9, otherChargeNote: ' Labour ' })).toEqual({
      otherCharge: 9,
      otherChargeNote: 'Labour',
    });
  });
});
