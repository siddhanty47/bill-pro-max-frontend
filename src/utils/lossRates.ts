import type { Inventory } from '../types';

/** Damage/short charges an agreement or quote line starts with: the item's own rates. */
export function defaultLossRates(item: Pick<Inventory, 'damageRate' | 'costPrice'>): {
  damageRate: number;
  shortRate: number;
} {
  return { damageRate: item.damageRate ?? 0, shortRate: item.costPrice ?? 0 };
}
