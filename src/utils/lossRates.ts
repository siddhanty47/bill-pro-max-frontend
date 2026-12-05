import type { Agreement, Inventory } from '../types';

/** Damage/short charges an agreement or quote line starts with: the item's own rates. */
export function defaultLossRates(item: Pick<Inventory, 'damageRate' | 'costPrice'>): {
  damageRate: number;
  shortRate: number;
} {
  return { damageRate: item.damageRate ?? 0, shortRate: item.costPrice ?? 0 };
}

/** Charge per unit for a loss line: the agreement's rate, else the item's own, else 0. */
export function lossRateFor(
  lossType: 'damage' | 'short' | 'need_repair',
  itemId: string,
  agreement: Agreement | undefined,
  item: Inventory | undefined
): number {
  const line = agreement?.rates?.find(r => r.itemId === itemId);
  if (lossType === 'short') return line?.shortRate ?? item?.costPrice ?? 0;
  return line?.damageRate ?? item?.damageRate ?? 0;
}
