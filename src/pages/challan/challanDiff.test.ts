import { describe, expect, it } from 'vitest';
import type { Challan } from '../../types';
import { buildChallanUpdate, challanDefaults } from './challanDiff';

const challan = (over: Partial<Challan> = {}): Challan =>
  ({
    _id: 'c1',
    type: 'delivery',
    date: '2025-11-10T00:00:00.000Z',
    items: [{ itemId: 'i1', itemName: 'Ladder', quantity: 4 }],
    status: 'draft',
    ...over,
  }) as Challan;

describe('buildChallanUpdate', () => {
  it('sends only the items when nothing else changed', () => {
    const c = challan({ transporterName: 'Shree', loadingCharge: 50 });
    expect(buildChallanUpdate(c, challanDefaults(c))).toEqual({
      items: [{ itemId: 'i1', quantity: 4 }],
    });
  });

  it('leaves never-set charges and text out, trims text, and sends new values', () => {
    const c = challan();
    const v = { ...challanDefaults(c), notes: '  Late  ', unloadingCharge: 75 as const };
    expect(buildChallanUpdate(c, v)).toEqual({
      items: [{ itemId: 'i1', quantity: 4 }],
      notes: 'Late',
      unloadingCharge: 75,
    });
  });

  it('never sends loss lines on a delivery challan', () => {
    const c = challan();
    const v = {
      ...challanDefaults(c),
      damagedItems: [
        {
          itemId: 'i1',
          itemName: 'Ladder',
          lossType: 'damage' as const,
          quantity: 1,
          damageRate: 10,
          note: '',
        },
      ],
    };
    expect(buildChallanUpdate(c, v).damagedItems).toBeUndefined();
  });

  it('sends an emptied loss list on a return', () => {
    const c = challan({
      type: 'return',
      damagedItems: [{ itemId: 'i1', itemName: 'Ladder', quantity: 1, damageRate: 10 }],
    });
    expect(buildChallanUpdate(c, { ...challanDefaults(c), damagedItems: [] }).damagedItems).toEqual(
      []
    );
  });
});
