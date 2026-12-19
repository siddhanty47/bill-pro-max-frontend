import { describe, expect, it } from 'vitest';
import { hsnCodeSchema, itemHsnSchema, sacCodeSchema } from './gstCodes';

describe('GST code formats (same rules as the backend)', () => {
  it.each([
    ['997313', true],
    [' 997313 ', true],
    ['730840', false],
    ['99731', false],
    ['', false],
  ])('SAC %j valid: %s', (code, ok) => {
    expect(sacCodeSchema.safeParse(code).success).toBe(ok);
  });

  it.each([
    ['7308', true],
    ['730840', true],
    ['73084000', true],
    ['73084', false],
    ['abcd', false],
  ])('HSN %j valid: %s', (code, ok) => {
    expect(hsnCodeSchema.safeParse(code).success).toBe(ok);
    expect(itemHsnSchema.safeParse(code).success).toBe(ok);
  });

  it('only an item may leave its HSN blank', () => {
    expect(hsnCodeSchema.safeParse('').success).toBe(false);
    expect(itemHsnSchema.safeParse('').success).toBe(true);
  });
});
