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

describe('other charge edits', () => {
  it('sends the note with a changed amount so the backend sees both', () => {
    const c = challan({ otherCharge: 500, otherChargeNote: 'Labour' });
    expect(buildChallanUpdate(c, { ...challanDefaults(c), otherCharge: 600 })).toEqual({
      items: [{ itemId: 'i1', quantity: 4 }],
      otherCharge: 600,
      otherChargeNote: 'Labour',
    });
  });

  it('sends the amount with a changed note', () => {
    const c = challan({ otherCharge: 500, otherChargeNote: 'Labour' });
    expect(buildChallanUpdate(c, { ...challanDefaults(c), otherChargeNote: ' Cleaning ' })).toEqual(
      {
        items: [{ itemId: 'i1', quantity: 4 }],
        otherCharge: 500,
        otherChargeNote: 'Cleaning',
      }
    );
  });

  it('clears both when the amount is emptied', () => {
    const c = challan({ otherCharge: 500, otherChargeNote: 'Labour' });
    expect(buildChallanUpdate(c, { ...challanDefaults(c), otherCharge: '' })).toEqual({
      items: [{ itemId: 'i1', quantity: 4 }],
      otherCharge: 0,
      otherChargeNote: '',
    });
  });
});
