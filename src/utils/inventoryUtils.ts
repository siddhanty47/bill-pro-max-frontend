/**
 * @file Inventory utilities
 * @description Compute rented and available from quantity history (client-side)
 */

import type { QuantityTransaction } from '../types';

function getRentedDelta(tx: QuantityTransaction): number {
  if (tx.rentedDelta != null) return tx.rentedDelta;
  switch (tx.type) {
    case 'challan_delivery':
      return tx.quantity;
    case 'challan_return':
      return -tx.quantity;
    case 'challan_delivery_reversed':
      return -tx.quantity;
    case 'challan_return_reversed':
      return tx.quantity;
    case 'challan_item_edit':
      return 0;
    default:
      return 0;
  }
}

export function computeRentedFromHistory(quantityHistory?: QuantityTransaction[]): number {
  return (quantityHistory || []).reduce((sum, tx) => sum + getRentedDelta(tx), 0);
}

/** Below zero when more is out than is owned (a purchase not entered yet); shown, never hidden. */
export function computeAvailable(totalQuantity: number, rentedQuantity: number): number {
  return totalQuantity - rentedQuantity;
}

/** Sum of the lines' quantities; a blank or invalid quantity counts as 0. */
export function sumQuantities(lines: ReadonlyArray<{ quantity?: unknown }> | undefined): number {
  return (lines ?? []).reduce<number>((n, l) => {
    const q = Number(l.quantity);
    return Number.isFinite(q) ? n + q : n;
  }, 0);
}
