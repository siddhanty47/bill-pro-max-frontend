import { describe, expect, it } from 'vitest';
import { defaultLossRates, lossRateFor } from './lossRates';
import type { Agreement, Inventory } from '../types';

const agreement = (rates: Array<Record<string, unknown>>) => ({ rates }) as unknown as Agreement;
const item = (over: Partial<Inventory>) => over as Inventory;

describe('defaultLossRates', () => {
  it('uses the item damage rate and cost price', () => {
    expect(defaultLossRates({ damageRate: 5, costPrice: 9 })).toEqual({
      damageRate: 5,
      shortRate: 9,
    });
  });
});

describe('lossRateFor', () => {
  const ag = agreement([{ itemId: 'i1', damageRate: 500, shortRate: 800 }]);
  const inv = item({ damageRate: 150, costPrice: 900 });

  it('prefers the agreement line', () => {
    expect(lossRateFor('damage', 'i1', ag, inv)).toBe(500);
    expect(lossRateFor('short', 'i1', ag, inv)).toBe(800);
  });

  it('treats need_repair like damage', () => {
    expect(lossRateFor('need_repair', 'i1', ag, inv)).toBe(500);
  });

  it('falls back to the inventory item when the line has no rate or no line', () => {
    const bare = agreement([{ itemId: 'i1' }]);
    expect(lossRateFor('damage', 'i1', bare, inv)).toBe(150);
    expect(lossRateFor('short', 'i1', bare, inv)).toBe(900);
    expect(lossRateFor('damage', 'i2', ag, inv)).toBe(150);
    expect(lossRateFor('short', 'i1', undefined, inv)).toBe(900);
  });

  it('returns 0 when nothing is known', () => {
    expect(lossRateFor('damage', 'i1', undefined, undefined)).toBe(0);
    expect(lossRateFor('short', 'i1', ag, item({}))).toBe(800);
    expect(lossRateFor('short', 'i9', undefined, item({}))).toBe(0);
  });
});
