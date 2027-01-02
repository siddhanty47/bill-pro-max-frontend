/**
 * @fileoverview Bulk actions for the Bills table: refresh out-of-date drafts (one bulk-refresh
 * call), mark as sent, send to client, download PDFs and delete, run per bill over the existing
 * endpoints with `runBulk`. Each action runs on the
 * bills it applies to; the others, and every failure, are listed as skipped in a "Done" dialog.
 */
import { useAccess } from '../../access/AccessContext';
import { useState, type ReactNode } from 'react';
import {
  useBulkRefreshBillsMutation,
  useDeleteBillMutation,
  useLazyDownloadBillPdfQuery,
  useSendBillEmailMutation,
  useUpdateBillStatusMutation,
} from '../../api/billApi';
import { getErrorMessage } from '../../api/baseApi';
import { Button, Modal } from '../../components/ui';
import { NegativeStockList, type NegativeStockSpan } from '../../components/BillIntegrity';
import { getApiError } from '../../utils/apiError';
import { isIssued } from '../../utils/billStatus';
import { runBulk } from '../../utils/runBulk';
import type { Bill } from '../../types';
import {
  plural,
  splitResults,
  useBulkOutcome,
  type ConfirmRequest,
  type RowSkip,
} from '../../components/bulk';
import dialogStyles from '../../components/bulk/BulkDialogs.module.css';
import styles from './BillDialogs.module.css';

export const OUT_OF_DATE_REASON = 'out of date, open it and press Refresh';
const NEGATIVE_WORDING = {
  markSent: { button: 'Mark as sent anyway', declined: 'stock below zero, not marked as sent' },
  email: { button: 'Send anyway', declined: 'stock below zero, not sent' },
} as const;

type Skip = RowSkip<Bill>;
type NegativeBill = { bill: Bill; spans: NegativeStockSpan[] };
type IssueKind = 'markSent' | 'email';

/** Bills that are not drafts can't be sent again. */
const notDraftReason = (bill: Bill) => (bill.status === 'cancelled' ? 'cancelled' : 'already sent');

function reasonFor(err: unknown): string {
  if (getApiError(err).code === 'BILL_OUT_OF_DATE') return OUT_OF_DATE_REASON;
  return getErrorMessage(err);
}

interface Options {
  businessId: string;
  /** The selected bills (row objects). */
  bills: Bill[];
  /** Called after a run with the ids that succeeded, so they leave the selection. */
  onSucceeded: (ids: string[]) => void;
  /** Opens a confirm dialog (from the page's `useConfirm`). */
  ask: (request: ConfirmRequest) => void;
}

export function useBillBulkActions({ businessId, bills, onSucceeded, ask }: Options) {
  const [updateBillStatus] = useUpdateBillStatusMutation();
  const [sendBillEmail] = useSendBillEmailMutation();
  const [deleteBill] = useDeleteBillMutation();
  const [downloadPdf] = useLazyDownloadBillPdfQuery();
  const [bulkRefresh] = useBulkRefreshBillsMutation();

  const {
    running,
    guard,
    busy,
    finish,
    runDownloads,
    dialog: outcomeDialog,
  } = useBulkOutcome<Bill>({
    rowKey: b => b._id,
    label: b => b.billNumber,
    noun: 'bills',
    onSucceeded,
  });
  const [negative, setNegative] = useState<{
    kind: IssueKind;
    items: NegativeBill[];
    done: string[];
    skipped: Skip[];
    order: Bill[];
  } | null>(null);

  const drafts = bills.filter(b => b.status === 'draft');
  const outOfDate = drafts.filter(b => b.drift != null);
  const removable = bills.filter(b => !isIssued(b));

  const issueOne = (kind: IssueKind, bill: Bill, acknowledgeNegative?: boolean) =>
    kind === 'markSent'
      ? updateBillStatus({
          businessId,
          billId: bill._id,
          status: 'sent',
          acknowledgeNegative,
        }).unwrap()
      : sendBillEmail({ businessId, billId: bill._id, acknowledgeNegative }).unwrap();

  const issueLine = (kind: IssueKind, n: number) =>
    kind === 'markSent' ? `${n} marked as sent` : `${n} sent`;

  /** First pass without the acknowledge flag; bills with negative stock are asked about together. */
  const runIssue = guard(async (kind: IssueKind) => {
    const order = bills;
    const skipped: Skip[] = bills
      .filter(b => b.status !== 'draft')
      .map(row => ({ row, reason: notDraftReason(row) }));
    // Out-of-date drafts never reach the API (same rule as the single-bill gate).
    const ready = drafts.filter(b => {
      if (b.drift == null) return true;
      skipped.push({ row: b, reason: OUT_OF_DATE_REASON });
      return false;
    });
    const results = await busy(() => runBulk(ready, bill => issueOne(kind, bill)));
    const done: string[] = [];
    const needAck: NegativeBill[] = [];
    for (const r of results) {
      if (r.ok) {
        done.push(r.item._id);
        continue;
      }
      const info = getApiError(r.error);
      if (info.code === 'NEGATIVE_STOCK_ACK_REQUIRED') {
        const spans = info.details?.negativeStock;
        needAck.push({
          bill: r.item,
          spans: Array.isArray(spans)
            ? (spans as NegativeStockSpan[])
            : (r.item.negativeStock ?? []),
        });
      } else {
        skipped.push({ row: r.item, reason: reasonFor(r.error) });
      }
    }
    if (needAck.length > 0) setNegative({ kind, items: needAck, done, skipped, order });
    else finish(issueLine(kind, done.length), done, skipped, order);
  });

  const declineNegative = () => {
    if (!negative) return;
    const { kind, items, done, skipped, order } = negative;
    setNegative(null);
    finish(
      issueLine(kind, done.length),
      done,
      [
        ...skipped,
        ...items.map(({ bill }) => ({ row: bill, reason: NEGATIVE_WORDING[kind].declined })),
      ],
      order
    );
  };

  const sendAnyway = guard(async () => {
    if (!negative) return;
    const { kind, items, done, skipped, order } = negative;
    const results = await busy(() =>
      runBulk(
        items.map(i => i.bill),
        bill => issueOne(kind, bill, true)
      )
    );
    setNegative(null);
    const retried = splitResults(results, b => b._id, reasonFor);
    const allDone = [...done, ...retried.done];
    finish(issueLine(kind, allDone.length), allDone, [...skipped, ...retried.skipped], order);
  });

  const runDownload = () =>
    runDownloads(
      bills,
      bill =>
        downloadPdf({
          businessId,
          billId: bill._id,
          fileName: `invoice-${bill.billNumber}.pdf`,
        }).unwrap(),
      reasonFor
    );

  const runDelete = guard(async () => {
    const order = bills;
    const skipped: Skip[] = bills
      .filter(isIssued)
      .map(row => ({ row, reason: "can't delete a sent bill" }));
    const results = await busy(() =>
      runBulk(removable, bill => deleteBill({ businessId, billId: bill._id }).unwrap())
    );
    const deleted = splitResults(results, b => b._id, reasonFor);
    finish(`${deleted.done.length} deleted`, deleted.done, [...skipped, ...deleted.skipped], order);
  });

  /** Out-of-date drafts in one call; issued and up-to-date bills are skipped here */
  const runRefresh = guard(async () => {
    const order = bills;
    const skipped: Skip[] = bills
      .filter(b => b.status !== 'draft')
      .map(row => ({ row, reason: notDraftReason(row) }));
    for (const b of drafts) if (b.drift == null) skipped.push({ row: b, reason: 'up to date' });
    if (outOfDate.length === 0) {
      finish('0 refreshed', [], skipped, order);
      return;
    }
    try {
      const result = await busy(() =>
        bulkRefresh({ businessId, billIds: outOfDate.map(b => b._id) }).unwrap()
      );
      const byId = new Map(bills.map(b => [b._id, b]));
      for (const f of result.failed) {
        const row = byId.get(f.billId);
        if (row) skipped.push({ row, reason: f.message });
      }
      for (const k of result.skipped) {
        const row = byId.get(k.billId);
        if (row)
          skipped.push({ row, reason: k.reason === 'issued' ? 'already sent' : 'up to date' });
      }
      const done = result.refreshed.map(x => x.billId);
      finish(`${done.length} refreshed`, done, skipped, order);
    } catch (err) {
      finish(
        '0 refreshed',
        [],
        [...skipped, ...outOfDate.map(row => ({ row, reason: reasonFor(err) }))],
        order
      );
    }
  });

  const canChange = useAccess().can('update', 'bill');
  const n = drafts.length;
  const actions: ReactNode = (
    <>
      {canChange && (
        <>
          <Button disabled={outOfDate.length === 0 || running} onClick={() => runRefresh()}>
            Refresh {outOfDate.length}
          </Button>
          <Button
            disabled={n === 0 || running}
            onClick={() =>
              ask({
                title: `Mark ${n} ${plural(n, 'bill', 'bills')} as sent?`,
                body:
                  n === 1
                    ? 'It will be locked. No email is sent.'
                    : 'They will be locked. No emails are sent.',
                confirmLabel: 'Mark as sent',
                onConfirm: () => runIssue('markSent'),
              })
            }
          >
            Mark {n} as sent
          </Button>
          <Button
            disabled={n === 0 || running}
            onClick={() =>
              ask({
                title:
                  n === 1 ? 'Email 1 bill to its client?' : `Email ${n} bills to their clients?`,
                confirmLabel: 'Send',
                onConfirm: () => runIssue('email'),
              })
            }
          >
            Send {n} to {plural(n, 'client', 'clients')}
          </Button>
        </>
      )}
      <Button disabled={bills.length === 0 || running} onClick={() => runDownload()}>
        Download {bills.length} {plural(bills.length, 'PDF', 'PDFs')}
      </Button>
      {canChange && (
        <Button
          variant="danger"
          disabled={removable.length === 0 || running}
          onClick={() =>
            ask({
              title: `Delete ${removable.length} ${plural(removable.length, 'bill', 'bills')}?`,
              body: "This can't be undone.",
              confirmLabel: 'Delete',
              danger: true,
              onConfirm: runDelete,
            })
          }
        >
          Delete {removable.length}
        </Button>
      )}
    </>
  );

  let dialog: ReactNode = null;
  if (negative) {
    const k = negative.items.length;
    dialog = (
      <Modal
        isOpen
        onClose={running ? () => {} : declineNegative}
        title={`${k} ${plural(k, 'bill shows', 'bills show')} stock below zero`}
      >
        <p className={dialogStyles.text}>These items were billed as 0 on these days.</p>
        {negative.items.map(({ bill, spans }) => (
          <div key={bill._id} className={`${dialogStyles.section} ${styles.billGroup}`}>
            <strong className="mono">{bill.billNumber}</strong>
            {spans.length > 0 && <NegativeStockList spans={spans} />}
          </div>
        ))}
        <div className={dialogStyles.actions}>
          <Button onClick={declineNegative} disabled={running}>
            Cancel
          </Button>
          <Button variant="primary" loading={running} onClick={sendAnyway}>
            {NEGATIVE_WORDING[negative.kind].button}
          </Button>
        </div>
      </Modal>
    );
  } else {
    dialog = outcomeDialog;
  }

  return { actions, dialog, running };
}
