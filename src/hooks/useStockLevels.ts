/**
 * @fileoverview Stock levels of inventory items, one rule for every screen
 * @description Rented = pieces delivered on challans (from quantity history) + opening stock
 * (pieces at parties from before the app, on active agreements). Available = owned − rented, so
 * available + rented always adds up to the total. The backend's stock checks use the same rule
 * (`InventoryRepository.inYard`). Until `known`, the opening stock is missing from every figure:
 * show a loader (`loading`) or a dash, never the number.
 */
import { useCallback, useMemo } from 'react';
import { useGetOpeningBalancesQuery } from '../api/inventoryApi';
import { computeAvailable, computeRentedFromHistory } from '../utils/inventoryUtils';
import type { Inventory } from '../types';

type StockItem = Pick<Inventory, '_id' | 'totalQuantity' | 'quantityHistory'>;

export function useStockLevels(businessId: string | null | undefined) {
  // `currentData`: after a business switch the last business's stock must not count as loaded
  const { currentData: opening, isFetching } = useGetOpeningBalancesQuery(businessId ?? '', {
    skip: !businessId,
  });
  const known = Boolean(opening);
  const loading = isFetching && !known;
  const openingOf = useCallback((itemId: string) => Number(opening?.[itemId] ?? 0), [opening]);
  return useMemo(() => {
    const rentedOf = (item: StockItem) =>
      computeRentedFromHistory(item.quantityHistory) + openingOf(item._id);
    const availableOf = (item: StockItem) => computeAvailable(item.totalQuantity, rentedOf(item));
    /** Share of the total that is out, as a whole percent (0 when nothing is owned) */
    const rentedPctOf = (item: StockItem) =>
      item.totalQuantity > 0 ? Math.round((rentedOf(item) / item.totalQuantity) * 100) : 0;
    /** "Avail: 60 pcs" for an item picker; no number until it is known */
    const availableLabelOf = (item: StockItem & Pick<Inventory, 'unit'>) => {
      if (known) return `Avail: ${availableOf(item)} ${item.unit}`;
      return loading ? 'Checking stock…' : undefined;
    };
    /** Why an item can't be deleted now; undefined = it can */
    const deleteBlockOf = (item: StockItem) => {
      if (loading) return 'Checking stock…';
      if (!known) return "Couldn't check the stock";
      return rentedOf(item) !== 0 ? 'Items are currently rented' : undefined;
    };
    return {
      openingOf,
      rentedOf,
      availableOf,
      rentedPctOf,
      availableLabelOf,
      deleteBlockOf,
      known,
      loading,
    };
  }, [openingOf, known, loading]);
}
