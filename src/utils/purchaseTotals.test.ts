import { describe, expect, it } from 'vitest';
import { purchaseTotals } from './purchaseTotals';

const azad = [
  { quantity: 200, costPerUnit: 231 },
  { quantity: 100, costPerUnit: 247 },
];

describe('purchaseTotals', () => {
  it('splits GST into CGST and SGST within a state', () => {
    expect(purchaseTotals({ items: azad, gstRate: 18, taxMode: 'intra' })).toEqual({
      itemTotals: [46200, 24700],
      itemsTotal: 70900,
      taxable: 70900,
      cgst: 6381,
      sgst: 6381,
      igst: 0,
      totalCost: 83662,
    });
  });

  it('charges IGST across states', () => {
    expect(purchaseTotals({ items: azad, gstRate: 18, taxMode: 'inter' })).toMatchObject({
      cgst: 0,
      sgst: 0,
      igst: 12762,
      totalCost: 83662,
    });
  });

  it('taxes other charges with the items', () => {
    const t = purchaseTotals({
      items: [{ quantity: 10, costPerUnit: 100 }],
      otherCharges: 200,
      gstRate: 18,
      taxMode: 'intra',
    });
    expect(t).toMatchObject({ itemsTotal: 1000, taxable: 1200, totalCost: 1416 });
  });

  it('rounds to paise and adds the round off', () => {
    const t = purchaseTotals({
      items: [{ quantity: 3, costPerUnit: 33.33 }],
      gstRate: 18,
      taxMode: 'intra',
      roundOff: 0.02,
    });
    expect(t).toMatchObject({ taxable: 99.99, cgst: 9, sgst: 9, totalCost: 118.01 });
  });

  it('has no GST by default', () => {
    const t = purchaseTotals({ items: [{ quantity: 5, costPerUnit: 10 }], taxMode: 'intra' });
    expect(t).toMatchObject({ cgst: 0, sgst: 0, igst: 0, totalCost: 50 });
  });
});
