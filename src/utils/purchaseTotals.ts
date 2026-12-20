/**
 * Money on a supplier's bill: items, other charges, GST and round off. Mirrors the backend's
 * `src/billing/purchaseTotals.ts`, which decides what is saved.
 */
export interface PurchaseTotals {
  itemTotals: number[];
  itemsTotal: number;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  totalCost: number;
}

const money = (n: number): number => Math.round(n * 100) / 100;

export function purchaseTotals(input: {
  items: Array<{ quantity: number; costPerUnit: number }>;
  otherCharges?: number;
  gstRate?: number;
  taxMode: 'intra' | 'inter';
  roundOff?: number;
}): PurchaseTotals {
  const rate = input.gstRate ?? 0;
  const itemTotals = input.items.map(i => money(i.quantity * i.costPerUnit));
  const itemsTotal = money(itemTotals.reduce((sum, t) => sum + t, 0));
  const taxable = money(itemsTotal + (input.otherCharges ?? 0));
  const half = input.taxMode === 'intra' ? money((taxable * rate) / 200) : 0;
  const igst = input.taxMode === 'inter' ? money((taxable * rate) / 100) : 0;
  return {
    itemTotals,
    itemsTotal,
    taxable,
    cgst: half,
    sgst: half,
    igst,
    totalCost: money(taxable + half + half + igst + (input.roundOff ?? 0)),
  };
}
