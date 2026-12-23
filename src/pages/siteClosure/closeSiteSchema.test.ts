import { describe, expect, it } from 'vitest';
import { closeSiteSchema } from './closeSiteSchema';
import type { ClosurePreview } from '../../types';

const preview = {
  items: [],
  money: [
    { purpose: 'security', held: 10000, billsOwe: 10000 },
    { purpose: 'advance', held: 10000, billsOwe: 10000 },
  ],
} as unknown as ClosurePreview;

const values = (adjusts: [number, number]) => ({
  items: [],
  money: adjusts.map(adjust => ({ adjust, rest: 'keep' as const })),
  refundDate: '',
  refundMethod: 'cash' as const,
  refundReference: '',
  reason: 'Client stopped paying',
});

describe('closeSiteSchema money', () => {
  it('lets both purposes together set up to what the bills owe', () => {
    expect(closeSiteSchema(preview).safeParse(values([6000, 4000])).success).toBe(true);
  });

  it('refuses both purposes together setting more than the bills owe', () => {
    const result = closeSiteSchema(preview).safeParse(values([10000, 10000]));
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]).toMatchObject({
      path: ['money', 1, 'adjust'],
      message: 'Up to ₹0',
    });
  });
});
