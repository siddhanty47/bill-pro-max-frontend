/**
 * @fileoverview "Refresh out-of-date bills" for the Bills page menu: counts the business's
 * out-of-date drafts, confirms, refreshes them all in one bulk-refresh call and shows the
 * "Done" dialog with whatever could not be refreshed.
 */
import { useState, type ReactNode } from 'react';
import { useBulkRefreshBillsMutation, useGetBillsPageQuery } from '../../api/billApi';
import { getErrorMessage } from '../../api/baseApi';
import {
  BulkResultDialog,
  plural,
  type BulkSkip,
  type ConfirmRequest,
} from '../../components/bulk';
import type { ActionItem } from '../../components/ui';
import { OUT_OF_DATE_FILTER } from '../../types';

interface Options {
  businessId: string;
  /** Opens a confirm dialog (from the page's `useConfirm`). */
  ask: (request: ConfirmRequest) => void;
}

export function useRefreshAllOutOfDate({ businessId, ask }: Options) {
  // Only the total matters: one row per page
  const { data } = useGetBillsPageQuery(
    { businessId, page: 1, pageSize: 1, status: OUT_OF_DATE_FILTER },
    { skip: !businessId }
  );
  const [bulkRefresh, { isLoading }] = useBulkRefreshBillsMutation();
  const [outcome, setOutcome] = useState<{ lines: string[]; skipped: BulkSkip[] } | null>(null);
  const count = data?.total ?? 0;

  const run = async () => {
    try {
      const result = await bulkRefresh({ businessId }).unwrap();
      setOutcome({
        lines: [`${result.refreshed.length} refreshed`],
        skipped: result.failed.map(f => ({ label: f.billNumber, reason: f.message })),
      });
    } catch (err) {
      setOutcome({
        lines: ['0 refreshed'],
        skipped: [{ label: 'Bills', reason: getErrorMessage(err), mono: false }],
      });
    }
  };

  const items: ActionItem[] =
    count > 0
      ? [
          {
            id: 'refresh-out-of-date',
            icon: 'refresh',
            label: `Refresh out-of-date bills (${count})`,
            disabled: isLoading,
            onSelect: () =>
              ask({
                title: `Refresh ${count} out-of-date ${plural(count, 'bill', 'bills')}?`,
                body: 'Each draft is repriced from current challans and rates. Bill numbers stay.',
                confirmLabel: 'Refresh',
                onConfirm: run,
              }),
          },
        ]
      : [];

  const dialog: ReactNode = outcome ? (
    <BulkResultDialog
      lines={outcome.lines}
      skipped={outcome.skipped}
      noun="bills"
      onClose={() => setOutcome(null)}
    />
  ) : null;

  return { items, dialog, running: isLoading };
}
