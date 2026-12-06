/**
 * @fileoverview Quotation display helpers shared by the list, detail page and PDF download.
 */
import type { QuotationDisplayStatus } from '../types';

/** Chip status + tone for a quote: converted reads "Active", an open quote is info */
export function quotationChip(status: QuotationDisplayStatus): {
  status: string;
  tone?: 'info';
} {
  if (status === 'converted') return { status: 'active' };
  if (status === 'quotation') return { status, tone: 'info' };
  return { status };
}

/** Backend PDF name: `quotation-QT-2026-27-0004.pdf` (anything outside `[A-Za-z0-9._-]` → `-`) */
export const quotationFileName = (quotationNumber: string): string =>
  `quotation-${quotationNumber.replace(/[^A-Za-z0-9._-]/g, '-')}.pdf`;
