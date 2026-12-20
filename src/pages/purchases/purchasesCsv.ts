/** @fileoverview The CSV of purchases: one row per purchase, amounts as plain numbers. */
import { csvDate, toCsv } from '../../utils/csv';
import type { Purchase } from '../../types';

export const purchasesCsv = (purchases: Purchase[]): string =>
  toCsv(
    ['Date', 'Bill no.', 'Supplier', 'Items', 'Pieces', 'CGST', 'SGST', 'IGST', 'Total'],
    purchases.map(p => [
      csvDate(p.date),
      p.invoiceNumber ?? '',
      p.supplierName,
      p.items.map(i => `${i.itemName} × ${i.quantity}`).join('; '),
      p.items.reduce((sum, i) => sum + i.quantity, 0),
      p.cgst,
      p.sgst,
      p.igst,
      p.totalCost,
    ])
  );
